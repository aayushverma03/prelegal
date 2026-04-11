"""Chat routes for the AI-powered document creator."""
from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlmodel import Session as DbSession, select

from . import llm
from .db import get_db
from .documents import get_document, list_documents
from .documents.registry import completion_count, field_is_filled, is_complete
from .models import DocumentDraft, User, utcnow
from .sessions import current_user

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatMessage(BaseModel):
    role: str
    content: str


class FieldOut(BaseModel):
    name: str
    label: str
    filled: bool


class SectionOut(BaseModel):
    heading: str
    body: list[str]


class DocumentSummaryOut(BaseModel):
    id: str
    name: str
    category: str
    short_description: str


class ChatState(BaseModel):
    messages: list[ChatMessage]
    document_type_id: str | None
    document_name: str | None
    fields: dict[str, str | int]
    field_specs: list[FieldOut]
    sections: list[SectionOut]
    filename_slug: str
    is_complete: bool
    filled_count: int
    total_count: int


class ChatIn(BaseModel):
    content: str


def _require_llm() -> None:
    if not llm.is_configured():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "OPENAI_API_KEY is not set on the server",
        )


def _load_or_create(db: DbSession, user_id: int) -> DocumentDraft:
    draft = db.exec(select(DocumentDraft).where(DocumentDraft.user_id == user_id)).first()
    if draft is not None:
        return draft
    seed_messages = [{"role": "assistant", "content": llm.initial_greeting()}]
    draft = DocumentDraft(
        user_id=user_id,
        document_type_id=None,
        fields_json="{}",
        messages_json=json.dumps(seed_messages),
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return draft


def _to_state(draft: DocumentDraft) -> ChatState:
    messages = [ChatMessage(**m) for m in json.loads(draft.messages_json)]
    fields: dict[str, str | int] = json.loads(draft.fields_json)

    if draft.document_type_id:
        doc = get_document(draft.document_type_id)
    else:
        doc = None

    if doc is None:
        return ChatState(
            messages=messages,
            document_type_id=None,
            document_name=None,
            fields=fields,
            field_specs=[],
            sections=[],
            filename_slug="document",
            is_complete=False,
            filled_count=0,
            total_count=0,
        )

    filled, total = completion_count(doc, fields)
    specs = [
        FieldOut(
            name=spec.name,
            label=spec.label,
            filled=field_is_filled(fields, spec.name),
        )
        for spec in doc.fields
    ]
    complete = is_complete(doc, fields)
    sections = [
        SectionOut(heading=s.heading, body=list(s.body))
        for s in (doc.render(fields) if complete else [])
    ]
    return ChatState(
        messages=messages,
        document_type_id=doc.id,
        document_name=doc.name,
        fields=fields,
        field_specs=specs,
        sections=sections,
        filename_slug=doc.filename_slug,
        is_complete=complete,
        filled_count=filled,
        total_count=total,
    )


def _save(db: DbSession, draft: DocumentDraft) -> None:
    draft.updated_at = utcnow()
    db.add(draft)
    db.commit()
    db.refresh(draft)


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
    history: list[dict[str, str]] = json.loads(draft.messages_json)
    fields: dict[str, str | int] = json.loads(draft.fields_json)

    try:
        if draft.document_type_id is None:
            result = llm.run_selection_turn(history, content)
            draft.messages_json = json.dumps(result.messages)
            if result.document_type_id is not None:
                draft.document_type_id = result.document_type_id
                draft.fields_json = "{}"
            _save(db, draft)
        else:
            doc = get_document(draft.document_type_id)
            if doc is None:
                raise HTTPException(
                    status.HTTP_500_INTERNAL_SERVER_ERROR,
                    f"draft references unknown document type '{draft.document_type_id}'",
                )
            result = llm.run_collection_turn(doc, fields, history, content)
            draft.fields_json = json.dumps(result.fields)
            draft.messages_json = json.dumps(result.messages)
            _save(db, draft)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY, f"LLM request failed: {exc}"
        ) from exc

    return _to_state(draft)


@router.post("/reset", response_model=ChatState)
def reset(
    user: User = Depends(current_user),
    db: DbSession = Depends(get_db),
) -> ChatState:
    existing = db.exec(select(DocumentDraft).where(DocumentDraft.user_id == user.id)).first()
    if existing is not None:
        db.delete(existing)
        db.commit()
    draft = _load_or_create(db, user.id)  # type: ignore[arg-type]
    return _to_state(draft)


# --------------------------------------------------------------------------- #
# Supported documents listing
# --------------------------------------------------------------------------- #

documents_router = APIRouter(prefix="/api/documents", tags=["documents"])


@documents_router.get("", response_model=list[DocumentSummaryOut])
def list_supported_documents() -> list[DocumentSummaryOut]:
    return [
        DocumentSummaryOut(
            id=d.id,
            name=d.name,
            category=d.category,
            short_description=d.short_description,
        )
        for d in list_documents()
    ]
