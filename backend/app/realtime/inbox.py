"""Per-user event socket: chat messages and friend requests.

One socket per signed-in client. The server pushes; the client never asks. The
hub lives in process memory, so this is single-worker today (like the arena).
"""

from __future__ import annotations

import asyncio
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect

from app import presence

QUEUE_SIZE = 64


class Inbox:
    def __init__(self) -> None:
        self._queues: dict[int, set[asyncio.Queue[dict[str, Any]]]] = {}

    def online(self, user_id: int) -> bool:
        return bool(self._queues.get(user_id))

    @property
    def connections(self) -> int:
        return sum(len(queues) for queues in self._queues.values())

    def push(self, user_id: int, event: dict[str, Any]) -> int:
        """Queue an event for every live connection of a user. Returns how many."""
        queues = self._queues.get(user_id)
        if not queues:
            return 0
        delivered = 0
        for queue in list(queues):
            try:
                queue.put_nowait(event)
                delivered += 1
            except asyncio.QueueFull:
                pass
        return delivered

    async def serve(self, ws: WebSocket, user_id: int) -> None:
        await ws.accept()
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=QUEUE_SIZE)
        self._queues.setdefault(user_id, set()).add(queue)
        presence.mark_online(user_id)
        pump = asyncio.create_task(self._pump(ws, queue))
        try:
            while True:
                # Clients only send keep-alives; reading is how we notice a close.
                await ws.receive_text()
        except (WebSocketDisconnect, RuntimeError):
            pass
        finally:
            pump.cancel()
            peers = self._queues.get(user_id)
            if peers is not None:
                peers.discard(queue)
                if not peers:
                    self._queues.pop(user_id, None)
            presence.mark_offline(user_id)

    async def _pump(self, ws: WebSocket, queue: asyncio.Queue[dict[str, Any]]) -> None:
        while True:
            event = await queue.get()
            try:
                await ws.send_json(event)
            except Exception:  # noqa: BLE001 - a closed socket ends the pump
                return


inbox = Inbox()

__all__ = ["inbox", "Inbox"]
