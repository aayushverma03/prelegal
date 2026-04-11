"""FastAPI application entrypoint."""
from contextlib import asynccontextmanager

from fastapi import FastAPI

from .auth import router as auth_router
from .chat import router as chat_router
from .db import init_db
from .mnda import router as mnda_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Prelegal Backend", lifespan=lifespan)
app.include_router(auth_router)
app.include_router(mnda_router)
app.include_router(chat_router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
