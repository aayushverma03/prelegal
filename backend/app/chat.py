"""Chat routes for the AI-powered MNDA creator."""
from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlmodel import Session as DbSession, select

from . import llm
from .db import get_db
from .mnda import MndaInput, MndaSection, build_sections, completion_count, is_complete
from .models import MndaDraft, User, utcnow
from .sessions import current_user

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatState(BaseModel):
    messages: list[ChatMessage]
    input: MndaInput
    sections: list[MndaSection]
    is_complete: bool
    filled_count: int
    total_count: int


class ChatIn(BaseModel):
    content: str


def _default_input() -> MndaInput:
    from datetime import date

    return MndaInput(
        party1={"company": "", "signatoryName": "", "title": "", "address": ""},
        party2={"company": "", "signatoryName": "", "title": "", "address": ""},
        purpose="",
        effectiveDate=date.today().isoformat(),
        mndaTermYears=1,
        confidentialityTermYears=1,
        governingLawState="Delaware",
        jurisdiction="New Castle County, Delaware",
    )


def _load_or_create(db: DbSession, user_id: int) -> MndaDraft:
    draft = db.exec(select(MndaDraft).where(MndaDraft.user_id == user_id)).first()
    if draft is not None:
        return draft
    seed_input = _default_input()
    seed_messages = [{"role": "assistant", "content": llm.initial_greeting()}]
    draft = MndaDraft(
        user_id=user_id,
        input_json=seed_input.model_dump_json(),
        messages_json=json.dumps(seed_messages),
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return draft


def _to_state(draft: MndaDraft) -> ChatState:
    inp = MndaInput.model_validate_json(draft.input_json)
    messages = [ChatMessage(**m) for m in json.loads(draft.messages_json)]
    filled, total = completion_count(inp)
    return ChatState(
        messages=messages,
        input=inp,
        sections=build_sections(inp),
        is_complete=filled == total,
        filled_count=filled,
        total_count=total,
    )


def _require_llm() -> None:
    if not llm.is_configured():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "OPENAI_API_KEY is not set on the server",
        )


@router.get("/state", response_model=ChatState)
def get_state(
    user: User = Depends(current_user),
    db: DbSession = Depends(get_db),
) -> ChatState:
    draft = _load_or_create(db, user.id)  # type: ignore[arg-type]
    return _to_state(draft)


@router.post("/message", response_model=ChatState)
def post_message(
    body: ChatIn,
    user: User = Depends(current_user),
    db: DbSession = Depends(get_db),
) -> ChatState:
    content = body.content.strip()
    if not content:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "message is empty")
    _require_llm()

    draft = _load_or_create(db, user.id)  # type: ignore[arg-type]
    inp = MndaInput.model_validate_json(draft.input_json)
    history: list[dict[str, str]] = json.loads(draft.messages_json)

    try:
        new_input, new_history, _assistant = llm.run_turn(inp, history, content)
    except Exception as exc:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY, f"LLM request failed: {exc}"
        ) from exc

    draft.input_json = new_input.model_dump_json()
    draft.messages_json = json.dumps(new_history)
    draft.updated_at = utcnow()
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return _to_state(draft)


@router.post("/reset", response_model=ChatState)
def reset(
    user: User = Depends(current_user),
    db: DbSession = Depends(get_db),
) -> ChatState:
    existing = db.exec(select(MndaDraft).where(MndaDraft.user_id == user.id)).first()
    if existing is not None:
        db.delete(existing)
        db.commit()
    draft = _load_or_create(db, user.id)  # type: ignore[arg-type]
    return _to_state(draft)
