"""SwamiSeva Digital API — FastAPI application entrypoint."""

from __future__ import annotations

import asyncio
import logging
import os
import time
import uuid
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .config import settings
from .db import Base, SessionLocal, engine
from .deps import _session_user
from .migrations import ensure_schema
from .realtime import hub
from .routers import aarti, auth, devotees, events, management, pahare, parayan, public, reports
from .seed import ensure_initial_accounts, seed_demo

logging.basicConfig(
    level=logging.INFO if not settings.is_production else logging.WARNING,
    format="%(asctime)s %(levelname)s %(name)s :: %(message)s",
)
logger = logging.getLogger("swami_seva")


@asynccontextmanager
async def lifespan(app: FastAPI):
    hub.bind_loop(asyncio.get_running_loop())
    # Bring the database to the latest revision before any ORM query runs.
    # This is additive/idempotent and never resets or truncates data.
    ensure_schema()
    auto_create = os.getenv("AUTO_CREATE_TABLES", "false").lower() in {"1", "true", "yes"}
    if auto_create or not settings.is_production:
        Base.metadata.create_all(bind=engine)
        logger.info("Database schema ensured (create_all) for env=%s", settings.env)
    with SessionLocal() as db:
        ensure_initial_accounts(db)
        seed_demo(db)
    logger.info("SwamiSeva API started env=%s", settings.env)
    yield
    logger.info("SwamiSeva API stopping")


app = FastAPI(
    title="Swami Seva Manmad API",
    description="API for श्री स्वामी समर्थ सेवा केंद्र, मनमाड — events, Pahare, Parayan, Aarti and devotee management.",
    version=settings.version,
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Requested-With"],
    expose_headers=["Content-Disposition", "X-Request-ID"],
)

# ------------------------------------------------------------------ rate limit

_buckets: dict[str, deque[float]] = defaultdict(deque)
_bucket_last_cleanup = time.time()


def _rate_limited(key: str, limit: int) -> bool:
    now = time.time()
    bucket = _buckets[key]
    while bucket and now - bucket[0] > 60:
        bucket.popleft()
    if len(bucket) >= limit:
        return True
    bucket.append(now)
    return False


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    started = time.perf_counter()

    global _bucket_last_cleanup
    if time.time() - _bucket_last_cleanup > 300:
        _buckets.clear()
        _bucket_last_cleanup = time.time()

    if request.url.path.startswith("/api/v1") and request.method != "OPTIONS":
        client = request.client.host if request.client else "unknown"
        is_login = request.url.path.endswith("/management/login")
        limit = settings.login_rate_limit_per_minute if is_login else settings.rate_limit_per_minute
        if _rate_limited(f"{client}:{request.url.path}", limit):
            return JSONResponse(
                status_code=429,
                content={"detail": "rate_limited", "request_id": request_id},
                headers={"Retry-After": "60", "X-Request-ID": request_id},
            )

    try:
        response = await call_next(request)
    except Exception:
        logger.exception("Unhandled error on %s %s [%s]", request.method, request.url.path, request_id)
        return JSONResponse(
            status_code=500,
            content={"detail": "internal_error", "request_id": request_id},
            headers={"X-Request-ID": request_id},
        )
    response.headers["X-Request-ID"] = request_id
    duration = (time.perf_counter() - started) * 1000
    if duration > 1500:
        logger.warning("Slow request %s %s %.0fms", request.method, request.url.path, duration)
    return response


# ---------------------------------------------------------------------- routes

app.include_router(auth.router)
app.include_router(devotees.router)
app.include_router(events.router)
app.include_router(pahare.router)
app.include_router(parayan.router)
app.include_router(aarti.router)
app.include_router(management.router)
app.include_router(reports.router)
app.include_router(public.router)


@app.get("/api/v1/health", tags=["system"])
def health():
    db_ok = True
    detail = "ok"
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception as exc:  # pragma: no cover - only on DB outage
        db_ok = False
        detail = "database_unavailable"
        logger.error("Health check DB failure: %s", exc)
    return {
        "status": "ok" if db_ok else "degraded",
        "detail": detail,
        "version": settings.version,
        "env": settings.env,
        "database": "ok" if db_ok else "error",
        "realtime_clients": hub.connection_count,
        "time": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/health", tags=["system"], include_in_schema=False)
def health_alias():
    """Deployment health probe (Render checks a host-level path)."""
    return health()


@app.get("/", include_in_schema=False)
def root():
    return {
        "name": "Swami Seva Manmad API",
        "version": settings.version,
        "docs": "/api/docs",
        "health": "/api/v1/health",
    }


@app.websocket("/api/v1/ws/public")
async def public_socket(websocket: WebSocket):
    """Read-only availability updates for the no-login devotee app."""
    await hub.connect_public(websocket)
    try:
        await websocket.send_text('{"type":"connected","payload":{"channel":"public"}}')
        while True:
            incoming = await websocket.receive_text()
            if incoming == "ping":
                await websocket.send_text('{"type":"pong"}')
    except WebSocketDisconnect:
        pass
    except Exception:  # pragma: no cover - network churn
        pass
    finally:
        hub.disconnect_public(websocket)


@app.websocket("/api/v1/ws/management")
async def management_socket(websocket: WebSocket):
    token = websocket.query_params.get("token") or websocket.cookies.get("ssm_session")
    user = None
    if token:
        with SessionLocal() as db:
            user = _session_user(db, token)
    if user is None:
        await websocket.close(code=4401)
        return

    await hub.connect(websocket, user.id)
    try:
        await websocket.send_text(
            '{"type":"connected","payload":{"user":"%s"}}' % user.username.replace('"', "")
        )
        while True:
            incoming = await websocket.receive_text()
            if incoming == "ping":
                await websocket.send_text('{"type":"pong"}')
    except WebSocketDisconnect:
        pass
    except Exception:  # pragma: no cover - network churn
        pass
    finally:
        hub.disconnect(websocket, user.id)
