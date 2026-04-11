"""Database engine and session helpers."""
from collections.abc import Iterator

from sqlalchemy import text
from sqlmodel import Session as DbSession, SQLModel, create_engine

from .config import settings

_connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=_connect_args)


def init_db() -> None:
    # PL-5 rename: the old mnda_draft table is replaced by document_draft.
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS mnda_draft"))
    SQLModel.metadata.create_all(engine)


def get_db() -> Iterator[DbSession]:
    with DbSession(engine) as session:
        yield session
