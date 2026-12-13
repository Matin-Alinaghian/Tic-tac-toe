"""Security headers and the access log line."""

import json
import logging


def test_security_headers_on_api(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    headers = response.headers
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["x-frame-options"] == "DENY"
    assert headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert headers["cross-origin-opener-policy"] == "same-origin"
    assert "frame-ancestors 'none'" in headers["content-security-policy"]
    assert "script-src 'self'" in headers["content-security-policy"]
    # Plain HTTP gets no HSTS.
    assert "strict-transport-security" not in headers


def test_hsts_behind_https_proxy(client):
    response = client.get("/api/health", headers={"X-Forwarded-Proto": "https"})
    assert response.headers["strict-transport-security"] == "max-age=31536000; includeSubDomains"


def test_access_log_is_json(client, caplog):
    with caplog.at_level(logging.INFO, logger="arena.access"):
        response = client.get("/api/health")
    assert response.status_code == 200
    lines = [json.loads(record.getMessage()) for record in caplog.records if record.name == "arena.access"]
    entry = next(line for line in lines if line["path"] == "/api/health")
    assert entry["event"] == "request"
    assert entry["method"] == "GET"
    assert entry["status"] == 200
    assert isinstance(entry["ms"], float)
