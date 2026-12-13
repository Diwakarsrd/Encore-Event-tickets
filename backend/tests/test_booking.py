from datetime import datetime, timedelta, timezone
from .conftest import register_user, headers, create_admin, create_event


def test_user_can_book_and_cancel_and_inventory_is_restored(client):
    admin = create_admin(client)
    user = register_user(client)
    event = create_event(client, admin).json()

    booked = client.post(f"/api/events/{event['id']}/book", json={"tickets": 3}, headers=headers(user))
    assert booked.status_code == 201
    body = booked.json()
    assert body["total_price"] == 1500
    assert body["status"] == "confirmed"
    assert client.get("/api/events", headers=headers(user)).json()[0]["seats_available"] == 7

    # Booking appears in /api/bookings/me
    my_bookings = client.get("/api/bookings/me", headers=headers(user))
    assert my_bookings.status_code == 200 and len(my_bookings.json()) == 1

    # Booking-time price is preserved even if admin later edits ticket_price
    current_event = client.get("/api/events", headers=headers(user)).json()[0]
    client.put(f"/api/events/{event['id']}", json={**current_event, "ticket_price": 900}, headers=headers(admin))
    assert client.get("/api/bookings/me", headers=headers(user)).json()[0]["total_price"] == 1500

    # Event with bookings cannot be deleted
    assert client.delete(f"/api/events/{event['id']}", headers=headers(admin)).status_code == 409

    cancelled = client.post(f"/api/bookings/{body['id']}/cancel", headers=headers(user))
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "cancelled"
    assert client.get("/api/events", headers=headers(user)).json()[0]["seats_available"] == 10


def test_invalid_ticket_count_does_not_change_inventory(client):
    admin = create_admin(client)
    user = register_user(client)
    event = create_event(client, admin).json()

    for bad_payload in [{"tickets": 0}, {"tickets": -2}, {"tickets": 2.5}, {"tickets": True}]:
        res = client.post(f"/api/events/{event['id']}/book", json=bad_payload, headers=headers(user))
        assert res.status_code == 422

    r = client.post(f"/api/events/{event['id']}/book", json={"tickets": 11}, headers=headers(user))
    assert r.status_code == 409
    assert client.get("/api/events", headers=headers(user)).json()[0]["seats_available"] == 10


def test_past_event_cannot_be_booked(client):
    admin = create_admin(client)
    user = register_user(client)
    past_event = create_event(
        client,
        admin,
        event_code="PAST-EVT",
        starts_at=(datetime.now(timezone.utc) - timedelta(hours=2)).isoformat(),
    ).json()

    res = client.post(f"/api/events/{past_event['id']}/book", json={"tickets": 1}, headers=headers(user))
    assert res.status_code == 400


def test_cannot_cancel_twice_or_cancel_another_users_booking(client):
    admin = create_admin(client)
    owner = register_user(client, email="owner@example.com")
    other = register_user(client, email="other@example.com")
    event = create_event(client, admin).json()
    b = client.post(f"/api/events/{event['id']}/book", json={"tickets": 1}, headers=headers(owner)).json()

    assert client.post(f"/api/bookings/{b['id']}/cancel", headers=headers(other)).status_code == 403
    assert client.post(f"/api/bookings/{b['id']}/cancel", headers=headers(owner)).status_code == 200
    assert client.post(f"/api/bookings/{b['id']}/cancel", headers=headers(owner)).status_code == 409


def test_cannot_cancel_booking_after_event_starts(client):
    admin = create_admin(client)
    user = register_user(client)
    event = create_event(client, admin, starts_at=(datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()).json()
    booking = client.post(f"/api/events/{event['id']}/book", json={"tickets": 2}, headers=headers(user)).json()

    # Move event start time into the past (simulating time passing)
    client.put(
        f"/api/events/{event['id']}",
        json={**event, "starts_at": (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()},
        headers=headers(admin),
    )
    res = client.post(f"/api/bookings/{booking['id']}/cancel", headers=headers(user))
    assert res.status_code == 400


def test_duplicate_event_code_rejected(client):
    admin = create_admin(client)
    create_event(client, admin)
    assert create_event(client, admin).status_code == 409
    assert create_event(client, admin, event_code=" EVT-001 ").status_code == 409
