"""Security headers, caching and the access log line."""

import json
import logging

import app.main as main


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


def _built_site(tmp_path):
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "index-abc12345.js").write_bytes(b"x" * 4000)
    (tmp_path / "index.html").write_text("<!doctype html><title>Arena</title>")
    return tmp_path


def test_built_assets_are_gzipped_and_kept(client, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "_WEB_DIR", _built_site(tmp_path))
    response = client.get("/assets/index-abc12345.js")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert response.headers["content-encoding"] == "gzip"
    # The body is decoded for the test, so the real bytes are still the file.
    assert response.content == b"x" * 4000


def test_pages_are_revalidated_and_missing_assets_are_404(client, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "_WEB_DIR", _built_site(tmp_path))
    page = client.get("/ludo")
    assert page.status_code == 200
    assert page.headers["cache-control"] == "no-cache"
    assert "Arena" in page.text
    missing = client.get("/assets/index-00000000.js")
    assert missing.status_code == 404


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
