"""The moderation queue: admin-only reading and status changes."""

from __future__ import annotations

import pytest
from starlette.websockets import WebSocketDisconnect

from app.core.config import settings


def test_reports_queue_is_admin_only(client, new_user):
    reporter_headers, _ = new_user("mod_reporter")
    target_headers, target = new_user("mod_target")
    admin_headers, admin = new_user("mod_admin")

    created = client.post(
        "/api/reports",
        json={"username": target["username"], "reason": "spam", "details": "Sent the same line 20 times."},
        headers=reporter_headers,
    )
    assert created.status_code == 201, created.text
    report_id = created.json()["id"]

    try:
        settings.admin_usernames = admin["username"]

        # A normal player cannot read or change the queue.
        assert client.get("/api/reports", headers=target_headers).status_code == 403
        assert (
            client.patch(f"/api/reports/{report_id}", json={"status": "actioned"}, headers=target_headers).status_code
            == 403
        )

        queue = client.get("/api/reports", headers=admin_headers)
        assert queue.status_code == 200, queue.text
        rows = queue.json()
        assert any(row["id"] == report_id for row in rows)
        row = next(row for row in rows if row["id"] == report_id)
        assert row["reason"] == "spam"
        assert row["details"] == "Sent the same line 20 times."
        assert row["status"] == "open"
        assert row["target"]["username"] == target["username"]
        assert row["reporter"]["username"] is not None

        # Filtering by state works.
        reviewed = client.get("/api/reports?state=reviewed", headers=admin_headers)
        assert reviewed.status_code == 200
        assert all(item["status"] == "reviewed" for item in reviewed.json())

        changed = client.patch(
            f"/api/reports/{report_id}", json={"status": "actioned"}, headers=admin_headers
        )
        assert changed.status_code == 200, changed.text
        assert changed.json()["status"] == "actioned"
        assert all(
            item["id"] != report_id
            for item in client.get("/api/reports?state=open", headers=admin_headers).json()
        )

        # Bad state, unknown id.
        assert (
            client.get("/api/reports?state=wat", headers=admin_headers).status_code == 422
        )
        assert (
            client.patch("/api/reports/999999", json={"status": "reviewed"}, headers=admin_headers).status_code
            == 404
        )
        assert (
            client.patch(f"/api/reports/{report_id}", json={"status": "closed"}, headers=admin_headers).status_code
            == 422
        )

        # The profile response tells the client whether to show the queue link.
        assert client.get("/api/auth/me", headers=admin_headers).json()["is_admin"] is True
        assert client.get("/api/auth/me", headers=target_headers).json()["is_admin"] is False
    finally:
        settings.admin_usernames = ""


def test_ban_and_unban_from_the_queue(client, new_user):
    reporter_headers, _ = new_user("ban_reporter")
    target_headers, target = new_user("ban_target")
    admin_headers, admin = new_user("ban_admin")
    target_token = target_headers["Authorization"].split(" ", 1)[1]

    created = client.post(
        "/api/reports",
        json={"username": target["username"], "reason": "harassment"},
        headers=reporter_headers,
    )
    assert created.status_code == 201, created.text
    report_id = created.json()["id"]

    try:
        settings.admin_usernames = admin["username"]

        assert (
            client.post(f"/api/reports/{report_id}/ban", headers=target_headers).status_code
            == 403
        )

        banned = client.post(f"/api/reports/{report_id}/ban", headers=admin_headers)
        assert banned.status_code == 200, banned.text
        assert banned.json()["status"] == "actioned"

        listed = client.get("/api/reports?state=all", headers=admin_headers).json()
        row = next(item for item in listed if item["id"] == report_id)
        assert row["target_banned"] is True

        # A banned player cannot log in, use an old token or open the arena socket.
        login = client.post(
            "/api/auth/login",
            json={"identifier": target["username"], "password": "Arena!2026"},
        )
        assert login.status_code == 403
        assert client.get("/api/auth/me", headers=target_headers).status_code == 403
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(f"/ws/arena?token={target_token}"):
                pass

        unbanned = client.post(f"/api/reports/{report_id}/unban", headers=admin_headers)
        assert unbanned.status_code == 200, unbanned.text
        assert unbanned.json()["status"] == "reviewed"
        assert (
            client.post(
                "/api/auth/login",
                json={"identifier": target["username"], "password": "Arena!2026"},
            ).status_code
            == 200
        )
        assert client.get("/api/auth/me", headers=target_headers).status_code == 200
        with client.websocket_connect(f"/ws/arena?token={target_token}") as socket:
            assert socket.receive_json()["type"] == "WELCOME"
    finally:
        settings.admin_usernames = ""
