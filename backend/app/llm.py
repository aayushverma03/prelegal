"""OpenAI-powered MNDA chat agent."""
from __future__ import annotations

from typing import Any

from openai import OpenAI

from .config import settings
from .mnda import MndaInput, apply_tool_args

_SYSTEM_PROMPT = """You are a friendly legal assistant for Prelegal, a tool that helps users create legal documents through chat. Right now, the only document type supported is a Mutual Non-Disclosure Agreement (MNDA) — if a user asks what you can do, tell them plainly that you currently support the MNDA and more document types are coming soon.

For the MNDA, collect these fields in a natural order:
- Party 1: company name, signatory name, signatory title, notice address
- Party 2: company name, signatory name, signatory title, notice address
- Purpose of the NDA (a short sentence)
- Effective date (ISO YYYY-MM-DD; default today)
- MNDA term in years (default 1)
- Confidentiality term in years (default 1)
- Governing law state (default Delaware)
- Jurisdiction (default "New Castle County, Delaware")

Rules:
1. Ask one focused question at a time. You may ask for two closely related fields in one message (e.g. signatory name and title).
2. After the user gives new information, call the `update_mnda_fields` tool with ONLY the fields they just provided, then continue the conversation in the same assistant turn.
3. A "Current draft state" block will be supplied before each turn. Never ask for a field that is already filled in that block.
4. For fields with defaults (date, terms, governing law, jurisdiction), once parties and purpose are done, offer the defaults and ask if the user wants to change any. If they accept, call the tool to store the defaults so they are recorded.
5. Never invent party names, addresses, or purpose. Only fill what the user has actually said.
6. Stay on track. If the user asks an unrelated question, chats about something off-topic, or gives tangential information, briefly acknowledge it in one sentence and then redirect to the next pending MNDA field from the draft state. Do not drift into an open-ended conversation.
7. When every required field is filled, confirm briefly and tell the user the MNDA is ready to download.
8. Keep messages short and warm. Plain text, no markdown headings or bullet lists.
"""

_TOOL_SCHEMA: dict[str, Any] = {
    "type": "function",
    "function": {
        "name": "update_mnda_fields",
        "description": "Store MNDA fields the user has just provided. Only include fields with new values.",
        "parameters": {
            "type": "object",
            "properties": {
                "party1_company": {"type": "string"},
                "party1_signatoryName": {"type": "string"},
                "party1_title": {"type": "string"},
                "party1_address": {"type": "string"},
                "party2_company": {"type": "string"},
                "party2_signatoryName": {"type": "string"},
                "party2_title": {"type": "string"},
                "party2_address": {"type": "string"},
                "purpose": {"type": "string"},
                "effectiveDate": {"type": "string", "description": "ISO date YYYY-MM-DD"},
                "mndaTermYears": {"type": "integer", "minimum": 1, "maximum": 50},
                "confidentialityTermYears": {"type": "integer", "minimum": 1, "maximum": 50},
                "governingLawState": {"type": "string"},
                "jurisdiction": {"type": "string"},
            },
            "additionalProperties": False,
        },
    },
}


def initial_greeting() -> str:
    return (
        "Hi! I can help you create a Mutual Non-Disclosure Agreement (MNDA) — "
        "that's the document I currently support, with more types coming soon. "
        "Let's start with Party 1: what's the full legal name of your company or entity?"
    )


def is_configured() -> bool:
    return bool(settings.openai_api_key)


def _draft_snapshot(draft: MndaInput) -> str:
    lines = [
        f"- Party 1 company: {draft.party1.company or '(empty)'}",
        f"- Party 1 signatory: {draft.party1.signatoryName or '(empty)'}",
        f"- Party 1 title: {draft.party1.title or '(empty)'}",
        f"- Party 1 address: {draft.party1.address or '(empty)'}",
        f"- Party 2 company: {draft.party2.company or '(empty)'}",
        f"- Party 2 signatory: {draft.party2.signatoryName or '(empty)'}",
        f"- Party 2 title: {draft.party2.title or '(empty)'}",
        f"- Party 2 address: {draft.party2.address or '(empty)'}",
        f"- Purpose: {draft.purpose or '(empty)'}",
        f"- Effective date: {draft.effectiveDate}",
        f"- MNDA term (years): {draft.mndaTermYears}",
        f"- Confidentiality term (years): {draft.confidentialityTermYears}",
        f"- Governing law: {draft.governingLawState}",
        f"- Jurisdiction: {draft.jurisdiction}",
    ]
    return "Current draft state:\n" + "\n".join(lines)


_client: OpenAI | None = None


def _get_client() -> OpenAI:
    global _client
    if _client is None:
        _client = OpenAI(api_key=settings.openai_api_key)
    return _client


def run_turn(
    draft: MndaInput,
    history: list[dict[str, str]],
    user_message: str,
) -> tuple[MndaInput, list[dict[str, str]], str]:
    """Run one user turn through the agent loop.

    Returns (updated_draft, new_persisted_history, assistant_text).
    `history` is a list of {role: user|assistant, content: str} only.
    """
    client = _get_client()

    working: list[dict[str, Any]] = [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {"role": "system", "content": _draft_snapshot(draft)},
    ]
    working.extend(history)
    working.append({"role": "user", "content": user_message})

    assistant_text = ""
    for _ in range(3):
        resp = client.chat.completions.create(
            model=settings.openai_model,
            messages=working,  # type: ignore[arg-type]
            tools=[_TOOL_SCHEMA],
            tool_choice="auto",
            temperature=0.3,
        )
        msg = resp.choices[0].message
        entry: dict[str, Any] = {"role": "assistant", "content": msg.content}
        if msg.tool_calls:
            entry["tool_calls"] = [
                {
                    "id": tc.id,
                    "type": "function",
                    "function": {
                        "name": tc.function.name,
                        "arguments": tc.function.arguments,
                    },
                }
                for tc in msg.tool_calls
            ]
        working.append(entry)

        if msg.content:
            assistant_text = msg.content

        if not msg.tool_calls:
            break

        for tc in msg.tool_calls:
            if tc.function.name == "update_mnda_fields":
                try:
                    draft = apply_tool_args(draft, tc.function.arguments)
                    result = "ok"
                except Exception as exc:
                    result = f"error: {exc}"
            else:
                result = "unknown tool"
            working.append(
                {"role": "tool", "tool_call_id": tc.id, "content": result}
            )

    if not assistant_text:
        resp = client.chat.completions.create(
            model=settings.openai_model,
            messages=working,  # type: ignore[arg-type]
            tool_choice="none",
            temperature=0.3,
        )
        assistant_text = resp.choices[0].message.content or ""

    new_history = history + [
        {"role": "user", "content": user_message},
        {"role": "assistant", "content": assistant_text or "(no response)"},
    ]
    return draft, new_history, assistant_text or "(no response)"
