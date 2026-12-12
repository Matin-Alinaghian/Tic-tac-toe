"""Direct messages between friends."""


def befriend(client, a_headers, a, b_headers, b):
    request = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    assert request.status_code == 201, request.text
    accepted = client.post(
        f"/api/friends/requests/{request.json()['id']}/accept", headers=b_headers
    )
    assert accepted.status_code == 200


def test_chat_requires_auth(client):
    assert client.get("/api/chat/threads").status_code == 401


def test_only_friends_can_message(client, new_user):
    a_headers, b_username = new_user("chat_a")
    b_headers, b = new_user("chat_b")

    blocked = client.post(
        f"/api/chat/{b['username']}", headers=a_headers, json={"body": "hi"}
    )
    assert blocked.status_code == 403
    assert "friends" in blocked.json()["detail"].lower()

    befriend(client, a_headers, b_username, b_headers, b)

    sent = client.post(f"/api/chat/{b['username']}", headers=a_headers, json={"body": "hi"})
    assert sent.status_code == 201, sent.text
    assert sent.json()["from_me"] is True


def test_history_both_sides_and_flags(client, new_user):
    a_headers, a = new_user("msg_a")
    b_headers, b = new_user("msg_b")
    befriend(client, a_headers, a, b_headers, b)

    client.post(f"/api/chat/{b['username']}", headers=a_headers, json={"body": "first"})
    client.post(f"/api/chat/{a['username']}", headers=b_headers, json={"body": "second"})

    from_a = client.get(f"/api/chat/{b['username']}", headers=a_headers).json()
    from_b = client.get(f"/api/chat/{a['username']}", headers=b_headers).json()

    assert [m["body"] for m in from_a["messages"]] == ["first", "second"]
    assert [m["from_me"] for m in from_a["messages"]] == [True, False]
    assert [m["from_me"] for m in from_b["messages"]] == [False, True]
    assert from_a["person"]["username"] == b["username"]


def test_unread_counter_and_mark_read(client, new_user):
    a_headers, a = new_user("unread_a")
    b_headers, b = new_user("unread_b")
    befriend(client, a_headers, a, b_headers, b)

    client.post(f"/api/chat/{b['username']}", headers=a_headers, json={"body": "one"})
    client.post(f"/api/chat/{b['username']}", headers=a_headers, json={"body": "two"})

    summary = client.get("/api/friends/summary", headers=b_headers).json()
    assert summary["unread"] == 2

    threads = client.get("/api/chat/threads", headers=b_headers).json()["threads"]
    assert len(threads) == 1
    assert threads[0]["person"]["username"] == a["username"]
    assert threads[0]["unread"] == 2
    assert threads[0]["last_body"] == "two"

    marked = client.post(f"/api/chat/{a['username']}/read", headers=b_headers)
    assert marked.status_code == 204
    assert client.get("/api/friends/summary", headers=b_headers).json()["unread"] == 0


def test_block_stops_messages(client, new_user):
    a_headers, a = new_user("blk_a")
    b_headers, b = new_user("blk_b")
    befriend(client, a_headers, a, b_headers, b)

    client.post("/api/friends/block", headers=a_headers, json={"username": b["username"]})

    assert client.get(f"/api/chat/{a['username']}", headers=b_headers).status_code == 403
    assert (
        client.post(f"/api/chat/{a['username']}", headers=b_headers, json={"body": "hello"}).status_code
        == 403
    )


def test_message_validation(client, new_user):
    a_headers, a = new_user("val_a")
    b_headers, b = new_user("val_b")
    befriend(client, a_headers, a, b_headers, b)

    assert client.post(f"/api/chat/{b['username']}", headers=a_headers, json={"body": "  "}).status_code == 422
    assert (
        client.post(f"/api/chat/{b['username']}", headers=a_headers, json={"body": "x" * 501}).status_code
        == 422
    )
    assert client.post(f"/api/chat/{a['username']}", headers=a_headers, json={"body": "me"}).status_code == 400
    assert client.post("/api/chat/nobody_here", headers=a_headers, json={"body": "hi"}).status_code == 404


def test_rate_limit(client, new_user):
    a_headers, a = new_user("rate_a")
    b_headers, b = new_user("rate_b")
    befriend(client, a_headers, a, b_headers, b)

    for index in range(20):
        response = client.post(
            f"/api/chat/{b['username']}", headers=a_headers, json={"body": f"m{index}"}
        )
        assert response.status_code == 201

    limited = client.post(f"/api/chat/{b['username']}", headers=a_headers, json={"body": "too many"})
    assert limited.status_code == 429
