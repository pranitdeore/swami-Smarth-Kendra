"""In-process realtime hub for management dashboards (WebSocket broadcast).

Publishing is safe from sync (threadpool) route handlers: the event is scheduled
onto the server's event loop with ``call_soon_threadsafe``.
"""

from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone

from fastapi import WebSocket


class RealtimeHub:
    def __init__(self) -> None:
        self._clients: dict[int, set[WebSocket]] = {}
        self._public: set[WebSocket] = set()
        self._loop: asyncio.AbstractEventLoop | None = None

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    async def connect(self, websocket: WebSocket, user_id: int) -> None:
        await websocket.accept()
        self._clients.setdefault(user_id, set()).add(websocket)
        self._loop = asyncio.get_running_loop()

    async def connect_public(self, websocket: WebSocket) -> None:
        """Anonymous devotee clients receive availability broadcasts."""
        await websocket.accept()
        self._public.add(websocket)
        self._loop = asyncio.get_running_loop()

    def disconnect_public(self, websocket: WebSocket) -> None:
        self._public.discard(websocket)

    def disconnect(self, websocket: WebSocket, user_id: int) -> None:
        sockets = self._clients.get(user_id)
        if sockets:
            sockets.discard(websocket)
            if not sockets:
                self._clients.pop(user_id, None)

    @property
    def connection_count(self) -> int:
        return sum(len(s) for s in self._clients.values()) + len(self._public)

    def publish(self, event_type: str, payload: dict | None = None) -> None:
        """Broadcast to every connected management client (sync-safe)."""
        message = {
            "type": event_type,
            "payload": payload or {},
            "at": datetime.now(timezone.utc).isoformat(),
        }
        if self._loop is None or self._loop.is_closed():
            return
        try:
            self._loop.call_soon_threadsafe(
                lambda: asyncio.create_task(self._broadcast(json.dumps(message, ensure_ascii=False)))
            )
        except RuntimeError:  # pragma: no cover - loop shutting down
            pass

    async def _broadcast(self, text: str) -> None:
        stale: list[tuple[int, WebSocket]] = []
        for user_id, sockets in list(self._clients.items()):
            for socket in list(sockets):
                try:
                    await socket.send_text(text)
                except Exception:
                    stale.append((user_id, socket))
        for user_id, socket in stale:
            self.disconnect(socket, user_id)
        stale_public: list[WebSocket] = []
        for socket in list(self._public):
            try:
                await socket.send_text(text)
            except Exception:
                stale_public.append(socket)
        for socket in stale_public:
            self.disconnect_public(socket)


hub = RealtimeHub()
