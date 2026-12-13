from datetime import datetime, timedelta, timezone
from .conftest import register_user, headers, create_admin, create_event


def test_registration_duplicate_email_and_login(client):
    token = register_user(client)
    assert client.post("/api/auth/register", json={"email": "user@example.com", "full_name": "Another", "password": "password123"}).status_code == 409
    login_res = client.post("/api/auth/login", json={"email": "user@example.com", "password": "password123"})
    assert login_res.status_code == 200
    assert client.post("/api/auth/login", json={"email": "user@example.com", "password": "wrongpassword"}).status_code == 401
    me_res = client.get("/api/auth/me", headers=headers(token))
    assert me_res.status_code == 200 and me_res.json()["email"] == "user@example.com"


def test_admin_only_event_management(client):
    user = register_user(client)
    admin = create_admin(client)
    data = {
        "event_code": "A1",
        "name": "Show",
        "venue": "Hall",
        "category": "theatre",
        "starts_at": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
        "ticket_price": 10,
        "seats_available": 2,
    }
    assert client.post("/api/events", json=data, headers=headers(user)).status_code == 403
    created = client.post("/api/events", json=data, headers=headers(admin))
    assert created.status_code == 201
    event_id = created.json()["id"]

    assert client.put(f"/api/events/{event_id}", json={**data, "name": "Updated"}, headers=headers(user)).status_code == 403
    assert client.post(f"/api/events/{event_id}/add-seats", json={"seats": 5}, headers=headers(user)).status_code == 403
    assert client.delete(f"/api/events/{event_id}", headers=headers(user)).status_code == 403


def test_unauthenticated_endpoints_rejected(client):
    assert client.get("/api/events").status_code == 401
    assert client.get("/api/events/search").status_code == 401
    assert client.get("/api/bookings/me").status_code == 401


def test_upcoming_list_and_search_filters(client):
    admin = create_admin(client)
    user = register_user(client)
    now = datetime.now(timezone.utc)

    # Past event should not appear in list or search
    create_event(client, admin, event_code="PAST-1", name="Old Show", starts_at=(now - timedelta(days=1)).isoformat())
    create_event(client, admin, event_code="CON-1", name="Indie Night", venue="Echo Club", category="concert", starts_at=(now + timedelta(days=2)).isoformat(), ticket_price=400)
    create_event(client, admin, event_code="CONF-1", name="PyConf India", venue="Tech Center", category="conference", starts_at=(now + timedelta(days=15)).isoformat(), ticket_price=1200)

    upcoming = client.get("/api/events", headers=headers(user))
    assert upcoming.status_code == 200
    assert [e["event_code"] for e in upcoming.json()] == ["CON-1", "CONF-1"]

    by_name = client.get("/api/events/search", params={"name": "Indie"}, headers=headers(user))
    assert [e["event_code"] for e in by_name.json()] == ["CON-1"]

    by_venue = client.get("/api/events/search", params={"venue": "Tech"}, headers=headers(user))
    assert [e["event_code"] for e in by_venue.json()] == ["CONF-1"]

    by_category = client.get("/api/events/search", params={"category": "concert"}, headers=headers(user))
    assert [e["event_code"] for e in by_category.json()] == ["CON-1"]

    by_price = client.get("/api/events/search", params={"min_price": 500, "max_price": 1500}, headers=headers(user))
    assert [e["event_code"] for e in by_price.json()] == ["CONF-1"]

    by_date = client.get(
        "/api/events/search",
        params={"date_from": (now + timedelta(days=10)).isoformat(), "date_to": (now + timedelta(days=20)).isoformat()},
        headers=headers(user),
    )
    assert [e["event_code"] for e in by_date.json()] == ["CONF-1"]


def test_admin_update_add_seats_and_delete_event(client):
    admin = create_admin(client)
    e1 = create_event(client, admin, event_code="EVT-1", name="First").json()
    e2 = create_event(client, admin, event_code="EVT-2", name="Second").json()

    # Updating to another event's code must be rejected
    dup_update = client.put(
        f"/api/events/{e2['id']}",
        json={**e2, "event_code": "EVT-1"},
        headers=headers(admin),
    )
    assert dup_update.status_code == 409

    # Valid update & add seats
    updated = client.put(
        f"/api/events/{e2['id']}",
        json={**e2, "name": "Second Revised", "ticket_price": 750},
        headers=headers(admin),
    )
    assert updated.status_code == 200 and updated.json()["name"] == "Second Revised"

    added = client.post(f"/api/events/{e2['id']}/add-seats", json={"seats": 15}, headers=headers(admin))
    assert added.status_code == 200 and added.json()["seats_available"] == 25

    assert client.post(f"/api/events/{e2['id']}/add-seats", json={"seats": 0}, headers=headers(admin)).status_code == 422

    # Delete event without bookings succeeds
    assert client.delete(f"/api/events/{e1['id']}", headers=headers(admin)).status_code == 204
    assert client.delete(f"/api/events/{e1['id']}", headers=headers(admin)).status_code == 404
