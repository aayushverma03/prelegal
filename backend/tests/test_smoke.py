"""End-to-end smoke: health, auth, gated MNDA build, chat plumbing."""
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


def test_mnda_requires_auth():
    r = client.post("/api/mnda/build", json={"party1": {}, "party2": {}})
    assert r.status_code == 401


def test_signup_login_and_build():
    creds = {"email": "alice@example.com", "password": "hunter2hunter2"}
    r = client.post("/api/auth/signup", json=creds)
    assert r.status_code == 201

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == creds["email"]

    inp = {
        "party1": {"company": "Acme", "signatoryName": "A", "title": "CEO", "address": "1 A St"},
        "party2": {"company": "Globex", "signatoryName": "B", "title": "CTO", "address": "2 B Rd"},
        "purpose": "Evaluating a partnership.",
        "effectiveDate": "2026-01-15",
        "mndaTermYears": 2,
        "confidentialityTermYears": 3,
        "governingLawState": "Delaware",
        "jurisdiction": "New Castle County, Delaware",
    }
    r = client.post("/api/mnda/build", json=inp)
    assert r.status_code == 200
    sections = r.json()["sections"]
    assert sections[0]["heading"] == "Mutual Non-Disclosure Agreement"
    joined = " ".join(p for s in sections for p in s["body"])
    assert "Acme" in joined
    assert "Globex" in joined
    assert "2 years" in joined
    assert "3 years" in joined

    r = client.post("/api/auth/logout")
    assert r.status_code == 204

    r = client.get("/api/auth/me")
    assert r.status_code == 401


def test_duplicate_signup_rejected():
    creds = {"email": "bob@example.com", "password": "secret12345"}
    assert client.post("/api/auth/signup", json=creds).status_code == 201
    assert client.post("/api/auth/signup", json=creds).status_code == 409


def test_bad_login():
    r = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "xxxxxxxx"},
    )
    assert r.status_code == 401


def test_chat_requires_auth():
    client.cookies.clear()
    assert client.get("/api/chat/state").status_code == 401
    assert client.post("/api/chat/message", json={"content": "hi"}).status_code == 401


def test_chat_state_creates_draft_and_reset_rotates_it():
    creds = {"email": "chat@example.com", "password": "secret12345"}
    assert client.post("/api/auth/signup", json=creds).status_code == 201

    r = client.get("/api/chat/state")
    assert r.status_code == 200
    body = r.json()
    assert len(body["messages"]) == 1
    assert body["messages"][0]["role"] == "assistant"
    assert body["is_complete"] is False
    assert body["input"]["governingLawState"] == "Delaware"
    assert body["sections"][0]["heading"] == "Mutual Non-Disclosure Agreement"

    # No OPENAI key -> 503
    r = client.post("/api/chat/message", json={"content": "Acme Inc"})
    assert r.status_code == 503

    # Empty message -> 422 (caught before LLM)
    r = client.post("/api/chat/message", json={"content": "   "})
    assert r.status_code == 422

    # Reset leaves a single greeting message
    r = client.post("/api/chat/reset")
    assert r.status_code == 200
    assert len(r.json()["messages"]) == 1

    client.post("/api/auth/logout")


def test_is_complete_logic():
    from app.mnda import (
        MndaInput,
        Party,
        apply_tool_args,
        completion_count,
        is_complete,
        pending_fields,
    )

    empty = MndaInput(party1=Party(), party2=Party())
    assert is_complete(empty) is False
    assert completion_count(empty) == (0, 9)
    assert len(pending_fields(empty)) == 9

    filled_party = Party(company="A", signatoryName="B", title="C", address="D")
    almost = MndaInput(party1=filled_party, party2=filled_party, purpose="")
    assert is_complete(almost) is False
    assert completion_count(almost) == (8, 9)
    assert pending_fields(almost) == ["Purpose"]

    full = MndaInput(party1=filled_party, party2=filled_party, purpose="Eval")
    assert is_complete(full) is True
    assert completion_count(full) == (9, 9)
    assert pending_fields(full) == []

    patched = apply_tool_args(
        empty,
        '{"party1_company": "Acme", "party1_signatoryName": "A", '
        '"party1_title": "CEO", "party1_address": "1 A St", '
        '"party2_company": "Globex", "party2_signatoryName": "B", '
        '"party2_title": "CTO", "party2_address": "2 B Rd", '
        '"purpose": "Eval"}',
    )
    assert is_complete(patched) is True
    assert patched.party1.company == "Acme"
    assert patched.party2.address == "2 B Rd"


def test_chat_state_exposes_progress():
    client.cookies.clear()
    creds = {"email": "progress@example.com", "password": "secret12345"}
    assert client.post("/api/auth/signup", json=creds).status_code == 201

    r = client.get("/api/chat/state")
    assert r.status_code == 200
    body = r.json()
    assert body["filled_count"] == 0
    assert body["total_count"] == 9
    assert body["is_complete"] is False
    client.post("/api/auth/logout")
