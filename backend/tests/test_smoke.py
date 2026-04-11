"""End-to-end smoke: health, auth, gated MNDA build."""
import os
import tempfile

os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mktemp(suffix='.db')}"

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
