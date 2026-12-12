"""Friends, requests, blocks and presence."""


def token_of(headers: dict[str, str]) -> str:
    return headers["Authorization"].split(" ", 1)[1]


def test_search_requires_auth(client):
    assert client.get("/api/users/search?q=any").status_code == 401


def test_search_finds_players_and_excludes_self_and_guests(client, new_user):
    me_headers, me = new_user("finder")
    other_headers, other = new_user("findee")
    guest = client.post("/api/auth/guest", json={"display_name": "findee_guest"}).json()

    found = client.get(f"/api/users/search?q={other['username'][:8]}", headers=me_headers)
    assert found.status_code == 200
    usernames = [p["username"] for p in found.json()["people"]]
    assert other["username"] in usernames
    assert me["username"] not in usernames
    assert guest["user"]["username"] not in usernames

    short = client.get("/api/users/search?q=a", headers=me_headers)
    assert short.status_code == 422

    # LIKE wildcards are escaped, so "b%" is a literal two-character search.
    wildcard = client.get("/api/users/search?q=b%25", headers=me_headers)
    assert wildcard.status_code == 200
    assert wildcard.json()["people"] == []


def test_request_accept_and_mutual_friend_list(client, new_user):
    a_headers, a = new_user("alice_f")
    b_headers, b = new_user("bob_f")

    sent = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    assert sent.status_code == 201, sent.text
    request_id = sent.json()["id"]

    duplicate = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    assert duplicate.status_code == 409

    self_request = client.post(
        "/api/friends/requests", headers=a_headers, json={"username": a["username"]}
    )
    assert self_request.status_code == 400

    summary_a = client.get("/api/friends/summary", headers=a_headers).json()
    summary_b = client.get("/api/friends/summary", headers=b_headers).json()
    assert summary_a["outgoing"] == 1
    assert summary_b["incoming"] == 1

    inbox = client.get("/api/friends/requests", headers=b_headers).json()
    assert len(inbox["incoming"]) == 1
    assert inbox["incoming"][0]["person"]["username"] == a["username"]
    assert inbox["incoming"][0]["person"]["relationship"] == "pending_in"

    accepted = client.post(f"/api/friends/requests/{request_id}/accept", headers=b_headers)
    assert accepted.status_code == 200
    assert accepted.json()["relationship"] == "friend"

    list_a = client.get("/api/friends", headers=a_headers).json()["people"]
    list_b = client.get("/api/friends", headers=b_headers).json()["people"]
    assert [p["username"] for p in list_a] == [b["username"]]
    assert [p["username"] for p in list_b] == [a["username"]]

    search = client.get(f"/api/users/search?q={b['username'][:8]}", headers=a_headers).json()
    assert search["people"][0]["relationship"] == "friend"

    # A friend request now says "already friends".
    again = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    assert again.status_code == 409


def test_decline_and_cancel(client, new_user):
    a_headers, a = new_user("cara")
    b_headers, b = new_user("dan")

    first = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    request_id = first.json()["id"]

    declined = client.post(f"/api/friends/requests/{request_id}/decline", headers=b_headers)
    assert declined.status_code == 204

    assert client.get("/api/friends", headers=a_headers).json()["people"] == []
    assert client.get("/api/friends/requests", headers=b_headers).json()["incoming"] == []

    second = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    assert second.status_code == 201
    cancelled = client.delete(f"/api/friends/requests/{second.json()['id']}", headers=a_headers)
    assert cancelled.status_code == 204
    assert client.get("/api/friends/summary", headers=a_headers).json()["outgoing"] == 0


def test_cannot_accept_someone_elses_request(client, new_user):
    a_headers, a = new_user("eve")
    _b_headers, b = new_user("fay")
    c_headers, _c = new_user("gus")

    request = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    request_id = request.json()["id"]
    stolen = client.post(f"/api/friends/requests/{request_id}/accept", headers=c_headers)
    assert stolen.status_code == 404


def test_remove_friend(client, new_user):
    a_headers, a = new_user("hana")
    b_headers, b = new_user("ivan")

    request = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    client.post(f"/api/friends/requests/{request.json()['id']}/accept", headers=b_headers)

    removed = client.delete(f"/api/friends/{b['username']}", headers=a_headers)
    assert removed.status_code == 204
    assert client.get("/api/friends", headers=a_headers).json()["people"] == []
    missing = client.delete(f"/api/friends/{b['username']}", headers=a_headers)
    assert missing.status_code == 404


def test_block_removes_friendship_and_blocks_requests(client, new_user):
    a_headers, a = new_user("jane")
    b_headers, b = new_user("kyle")

    request = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    client.post(f"/api/friends/requests/{request.json()['id']}/accept", headers=b_headers)

    blocked = client.post("/api/friends/block", headers=a_headers, json={"username": b["username"]})
    assert blocked.status_code == 200
    assert blocked.json()["relationship"] == "blocked"

    assert client.get("/api/friends", headers=a_headers).json()["people"] == []
    assert client.get("/api/friends", headers=b_headers).json()["people"] == []

    blocked_search = client.get(f"/api/users/search?q={b['username'][:8]}", headers=a_headers).json()
    assert blocked_search["people"][0]["relationship"] == "blocked"

    rejected = client.post("/api/friends/requests", headers=b_headers, json={"username": a["username"]})
    assert rejected.status_code == 403

    unblock = client.delete(f"/api/friends/block/{b['username']}", headers=a_headers)
    assert unblock.status_code == 204
    retry = client.post("/api/friends/requests", headers=b_headers, json={"username": a["username"]})
    assert retry.status_code == 201


def test_presence_tracks_open_socket(client, new_user):
    a_headers, a = new_user("live_a")
    b_headers, b = new_user("live_b")

    request = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    client.post(f"/api/friends/requests/{request.json()['id']}/accept", headers=b_headers)

    before = client.get("/api/friends", headers=b_headers).json()["people"]
    assert before[0]["online"] is False

    with client.websocket_connect(f"/ws/arena?token={token_of(a_headers)}") as socket:
        assert socket.receive_json()["type"] == "WELCOME"
        during = client.get("/api/friends", headers=b_headers).json()["people"]
        assert during[0]["online"] is True

    after = client.get("/api/friends", headers=b_headers).json()["people"]
    assert after[0]["online"] is False
