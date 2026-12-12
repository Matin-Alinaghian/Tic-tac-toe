"""In-process presence registry.

The arena marks a user online while at least one socket is attached. REST
handlers read this to show friend status. A multi-worker deployment needs this
in Redis (see docs/ROADMAP.md).
"""

from __future__ import annotations

from datetime import UTC, datetime

_connections: dict[int, int] = {}
_last_seen: dict[int, datetime] = {}


def mark_online(user_id: int) -> None:
    _connections[user_id] = _connections.get(user_id, 0) + 1


def mark_offline(user_id: int) -> None:
    remaining = _connections.get(user_id, 0) - 1
    if remaining <= 0:
        _connections.pop(user_id, None)
        _last_seen[user_id] = datetime.now(UTC)
    else:
        _connections[user_id] = remaining


def is_online(user_id: int) -> bool:
    return user_id in _connections


def online_ids() -> set[int]:
    return set(_connections)


def last_seen(user_id: int) -> datetime | None:
    return _last_seen.get(user_id)


def reset() -> None:
    """Test helper: clear all presence state."""
    _connections.clear()
    _last_seen.clear()
