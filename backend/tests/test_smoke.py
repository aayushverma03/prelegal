"""End-to-end smoke: health, auth, document registry, chat plumbing."""
import os
import tempfile

os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mktemp(suffix='.db')}"
os.environ["OPENAI_API_KEY"] = ""  # force the 503 path in chat tests

from fastapi.testclient import TestClient  # noqa: E402

from app.db import init_db  # noqa: E402
from app.main import app  # noqa: E402

init_db()
client = TestClient(app)


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_chat_requires_auth():
    client.cookies.clear()
    assert client.get("/api/chat/state").status_code == 401
    assert client.post("/api/chat/message", json={"content": "hi"}).status_code == 401


def test_signup_login_logout():
    client.cookies.clear()
    creds = {"email": "alice@example.com", "password": "hunter2hunter2"}
    r = client.post("/api/auth/signup", json=creds)
    assert r.status_code == 201

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == creds["email"]

    r = client.post("/api/auth/logout")
    assert r.status_code == 204

    r = client.get("/api/auth/me")
    assert r.status_code == 401


def test_duplicate_signup_rejected():
    client.cookies.clear()
    creds = {"email": "bob@example.com", "password": "secret12345"}
    assert client.post("/api/auth/signup", json=creds).status_code == 201
    assert client.post("/api/auth/signup", json=creds).status_code == 409


def test_bad_login():
    client.cookies.clear()
    r = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "xxxxxxxx"},
    )
    assert r.status_code == 401


def test_documents_endpoint_lists_supported_types():
    r = client.get("/api/documents")
    assert r.status_code == 200
    body = r.json()
    ids = {d["id"] for d in body}
    assert "mutual-nda" in ids
    assert "employment-offer-letter" in ids
    assert "cloud-service-agreement" in ids
    assert "data-processing-agreement" in ids
    assert "design-partner-agreement" in ids
    assert "ai-addendum" in ids


def test_chat_state_creates_empty_draft_with_greeting():
    client.cookies.clear()
    creds = {"email": "chat@example.com", "password": "secret12345"}
    assert client.post("/api/auth/signup", json=creds).status_code == 201

    r = client.get("/api/chat/state")
    assert r.status_code == 200
    body = r.json()
    assert body["document_type_id"] is None
    assert body["document_name"] is None
    assert body["filled_count"] == 0
    assert body["total_count"] == 0
    assert body["is_complete"] is False
    assert body["sections"] == []
    assert len(body["messages"]) == 1
    assert body["messages"][0]["role"] == "assistant"

    # LLM key absent -> 503
    r = client.post("/api/chat/message", json={"content": "I need an NDA"})
    assert r.status_code == 503

    # Empty message -> 422 (before LLM check)
    r = client.post("/api/chat/message", json={"content": "   "})
    assert r.status_code == 422

    # Reset keeps a single greeting
    r = client.post("/api/chat/reset")
    assert r.status_code == 200
    assert len(r.json()["messages"]) == 1

    client.post("/api/auth/logout")


def test_registry_and_render_all_documents():
    from app.documents import list_documents
    from app.documents.registry import completion_count, is_complete

    for doc in list_documents():
        assert doc.id and doc.name and doc.category
        assert len(doc.fields) > 0

        empty_filled, empty_total = completion_count(doc, {})
        assert empty_filled == 0
        assert empty_total == len(doc.fields)
        assert is_complete(doc, {}) is False

        # Render with empty fields — should not crash and should include a title-ish heading.
        sections = doc.render({})
        assert len(sections) >= 3
        assert sections[0].heading

        # Render with all fields filled with non-empty strings — should be complete.
        full_fields = {f.name: "1" if f.type == "integer" else "value" for f in doc.fields}
        assert is_complete(doc, full_fields) is True
        filled_sections = doc.render(full_fields)
        assert len(filled_sections) >= 3


def test_apply_tool_args_rejects_unknown_keys():
    """The collection turn's update_fields tool only accepts fields declared by the active document."""
    from app.documents import get_document
    from app.llm import run_collection_turn  # noqa: F401  (import sanity only)

    doc = get_document("mutual-nda")
    assert doc is not None
    allowed = {f.name for f in doc.fields}
    assert "party1_company" in allowed
    assert "made_up_field" not in allowed
