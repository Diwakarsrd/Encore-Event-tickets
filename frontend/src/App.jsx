import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CircleUserRound,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Ticket,
  Trash2,
  Armchair,
  X,
} from "lucide-react";
import { request, token } from "./api";

const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);

const dateParts = (value) => {
  const date = new Date(value);
  return {
    day: date.toLocaleDateString("en-IN", { day: "2-digit" }),
    month: date.toLocaleDateString("en-IN", { month: "short" }).toUpperCase(),
    full: date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }),
  };
};

const toLocalInputValue = (isoValue) => {
  if (!isoValue) return "";
  const d = new Date(isoValue);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const palettes = ["poster-coral", "poster-blue", "poster-olive", "poster-plum"];
const CATEGORIES = ["concert", "conference", "sports", "theatre"];

const emptyFilters = {
  q: "",
  venue: "",
  category: "",
  date_from: "",
  date_to: "",
  min_price: "",
  max_price: "",
};

export default function App() {
  const [user, setUser] = useState(null);
  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [page, setPage] = useState("events");
  const [filters, setFilters] = useState(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [auth, setAuth] = useState("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [seatsEvent, setSeatsEvent] = useState(null);
  const [extraSeats, setExtraSeats] = useState(50);
  const [deletingEvent, setDeletingEvent] = useState(null);
  const [notice, setNotice] = useState("");

  async function load() {
    if (!token()) return;
    try {
      const [u, e] = await Promise.all([request("/api/auth/me"), request("/api/events")]);
      setUser(u);
      setEvents(e);
    } catch {
      localStorage.removeItem("token");
      setUser(null);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (page === "bookings" && user) {
      request("/api/bookings/me")
        .then(setBookings)
        .catch((e) => setError(e.message));
    }
  }, [page, user]);

  async function submitAuth(ev) {
    ev.preventDefault();
    setError("");
    setBusy(true);
    const f = new FormData(ev.currentTarget);
    try {
      const payload =
        auth === "login"
          ? { email: f.get("email"), password: f.get("password") }
          : { email: f.get("email"), full_name: f.get("full_name"), password: f.get("password") };
      const data = await request(`/api/auth/${auth}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      localStorage.setItem("token", data.access_token);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function search(overrideFilters = filters) {
    setError("");
    const params = new URLSearchParams();
    if (overrideFilters.q.trim()) params.set("q", overrideFilters.q.trim());
    if (overrideFilters.venue.trim()) params.set("venue", overrideFilters.venue.trim());
    if (overrideFilters.category.trim()) params.set("category", overrideFilters.category.trim());
    if (overrideFilters.date_from) {
      params.set("date_from", new Date(`${overrideFilters.date_from}T00:00:00`).toISOString());
    }
    if (overrideFilters.date_to) {
      params.set("date_to", new Date(`${overrideFilters.date_to}T23:59:59`).toISOString());
    }
    if (overrideFilters.min_price !== "") params.set("min_price", overrideFilters.min_price);
    if (overrideFilters.max_price !== "") params.set("max_price", overrideFilters.max_price);

    const qs = params.toString();
    try {
      setEvents(await request(qs ? `/api/events/search?${qs}` : "/api/events"));
    } catch (e) {
      setError(e.message);
    }
  }

  async function clearFilters() {
    setFilters(emptyFilters);
    await search(emptyFilters);
  }

  async function book() {
    if (!selected) return;
    setError("");
    try {
      await request(`/api/events/${selected.id}/book`, {
        method: "POST",
        body: JSON.stringify({ tickets: Number(quantity) }),
      });
      setSelected(null);
      setNotice("Your tickets are confirmed. See you there.");
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function cancel(id) {
    setError("");
    try {
      await request(`/api/bookings/${id}/cancel`, { method: "POST" });
      setBookings(await request("/api/bookings/me"));
      await load();
      setNotice("Booking cancelled and seats returned.");
    } catch (e) {
      setError(e.message);
    }
  }

  async function createEvent(ev) {
    ev.preventDefault();
    setError("");
    const f = new FormData(ev.currentTarget);
    const data = Object.fromEntries(f.entries());
    data.starts_at = new Date(data.starts_at).toISOString();
    data.ticket_price = Number(data.ticket_price);
    data.seats_available = Number(data.seats_available);
    try {
      await request("/api/events", { method: "POST", body: JSON.stringify(data) });
      ev.currentTarget.reset();
      setShowCreate(false);
      await load();
      setNotice("Event added to the lineup.");
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveEditEvent(ev) {
    ev.preventDefault();
    if (!editingEvent) return;
    setError("");
    const f = new FormData(ev.currentTarget);
    const data = Object.fromEntries(f.entries());
    data.starts_at = new Date(data.starts_at).toISOString();
    data.ticket_price = Number(data.ticket_price);
    data.seats_available = Number(data.seats_available);
    try {
      await request(`/api/events/${editingEvent.id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      });
      setEditingEvent(null);
      await load();
      setNotice("Event details updated.");
    } catch (e) {
      setError(e.message);
    }
  }

  async function submitAddSeats(ev) {
    ev.preventDefault();
    if (!seatsEvent) return;
    setError("");
    try {
      await request(`/api/events/${seatsEvent.id}/add-seats`, {
        method: "POST",
        body: JSON.stringify({ seats: Number(extraSeats) }),
      });
      setSeatsEvent(null);
      await load();
      setNotice("Seats added to event.");
    } catch (e) {
      setError(e.message);
    }
  }

  async function confirmDeleteEvent() {
    if (!deletingEvent) return;
    setError("");
    try {
      await request(`/api/events/${deletingEvent.id}`, { method: "DELETE" });
      setDeletingEvent(null);
      await load();
      setNotice("Event removed from the lineup.");
    } catch (e) {
      setError(e.message);
      setDeletingEvent(null);
    }
  }

  const upcoming = useMemo(
    () => events.filter((e) => new Date(e.starts_at) > new Date()),
    [events]
  );

  const hasActiveFilters = Object.values(filters).some((v) => String(v).trim() !== "");

  if (!user) {
    return (
      <main className="auth-shell">
        <section className="auth-story">
          <div className="wordmark">
            <span className="brand-mark">
              <Ticket size={18} />
            </span>{" "}
            encore<span className="wordmark-period">.</span>
          </div>
          <div className="story-copy">
            <p className="eyebrow">A good night starts somewhere</p>
            <h1>
              Make room
              <br />
              for <em>the good stuff.</em>
            </h1>
            <p className="story-subtitle">
              Small rooms. Big names. New discoveries. Find the things worth leaving home for.
            </p>
          </div>
          <div className="story-footer">
            <span>Independent events, all in one place.</span>
            <span>01 — 04</span>
          </div>
          <div className="story-stamp">
            GO
            <br />
            OUT
            <br />
            MORE
          </div>
        </section>
        <section className="auth-panel">
          <form onSubmit={submitAuth} className="auth-form">
            <p className="eyebrow muted-eyebrow">
              {auth === "login" ? "Good to have you back" : "Your next story starts here"}
            </p>
            <h2>{auth === "login" ? "Sign in" : "Create an account"}</h2>
            <p className="form-intro">
              {auth === "login" ? "Pick up where you left off." : "A few details and you're in."}
            </p>
            {auth === "register" && (
              <label>
                Your name
                <input
                  name="full_name"
                  required
                  minLength="2"
                  className="field"
                  placeholder="e.g. Alex Morgan"
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                required
                className="field"
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                minLength="8"
                className="field"
                placeholder="At least 8 characters"
              />
            </label>
            {error && <p className="error-message">{error}</p>}
            <button type="submit" disabled={busy} className="button button-dark full-button">
              {busy ? "One moment…" : auth === "login" ? "Sign in" : "Create account"}
              <ArrowUpRight size={17} />
            </button>
            <p className="switch-auth">
              {auth === "login" ? "New around here?" : "Already have an account?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setAuth(auth === "login" ? "register" : "login");
                  setError("");
                }}
              >
                {auth === "login" ? "Create an account" : "Sign in instead"}
              </button>
            </p>
          </form>
          <div className="auth-note">
            ENCORE EVENTS <span>·</span> BENGALURU &amp; BEYOND
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-inner">
          <button className="wordmark header-brand" onClick={() => setPage("events")}>
            <span className="brand-mark">
              <Ticket size={17} />
            </span>{" "}
            encore<span className="wordmark-period">.</span>
          </button>
          <nav className="main-nav">
            <button
              className={page === "events" ? "nav-link active" : "nav-link"}
              onClick={() => setPage("events")}
            >
              Discover
            </button>
            <button
              className={page === "bookings" ? "nav-link active" : "nav-link"}
              onClick={() => setPage("bookings")}
            >
              My Bookings
            </button>
          </nav>
          <div className="account-area">
            <span className="account-name">
              <CircleUserRound size={17} /> {user.full_name}
            </span>
            <button
              className="icon-button"
              title="Sign out"
              onClick={() => {
                localStorage.removeItem("token");
                setUser(null);
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </header>

      <main className="content-wrap">
        {page === "events" ? (
          <>
            <section className="intro-row">
              <div>
                <p className="eyebrow muted-eyebrow">THE CITY IS YOURS</p>
                <h1>
                  Find your <em>next thing.</em>
                </h1>
                <p className="intro-copy">
                  A gig, a game, a conversation that stays with you. It&apos;s all happening.
                </p>
              </div>
              <div className="issue-note">
                <span className="issue-line" />
                CURATED FOR THE CURIOUS
                <br />
                <strong>VOL. 01 / 2026</strong>
              </div>
            </section>

            <section className="search-row">
              <div className="search-box">
                <Search size={18} />
                <input
                  aria-label="Search events"
                  value={filters.q}
                  onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && search()}
                  placeholder="Try an event name, venue, or category…"
                />
                <button type="button" onClick={() => search()}>
                  Search <ArrowUpRight size={15} />
                </button>
              </div>
              <button
                type="button"
                className="button button-outline"
                onClick={() => setShowFilters(!showFilters)}
              >
                <SlidersHorizontal size={15} /> Filters
              </button>
              {user.role === "admin" && (
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => setShowCreate(!showCreate)}
                >
                  <Plus size={16} /> Add event
                </button>
              )}
            </section>

            {showFilters && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  search();
                }}
                className="filter-panel"
              >
                <div className="filter-grid">
                  <label className="filter-field">
                    <span>Category</span>
                    <select
                      aria-label="Filter by category"
                      value={filters.category}
                      onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                      className="field"
                    >
                      <option value="">All categories</option>
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="filter-field">
                    <span>Venue</span>
                    <input
                      aria-label="Filter by venue"
                      value={filters.venue}
                      onChange={(e) => setFilters({ ...filters, venue: e.target.value })}
                      placeholder="Any venue"
                      className="field"
                    />
                  </label>
                  <label className="filter-field">
                    <span>From date</span>
                    <input
                      aria-label="From date"
                      type="date"
                      value={filters.date_from}
                      onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
                      className="field"
                    />
                  </label>
                  <label className="filter-field">
                    <span>To date</span>
                    <input
                      aria-label="To date"
                      type="date"
                      value={filters.date_to}
                      onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
                      className="field"
                    />
                  </label>
                  <label className="filter-field">
                    <span>Min price (₹)</span>
                    <input
                      aria-label="Min price"
                      type="number"
                      min="0"
                      value={filters.min_price}
                      onChange={(e) => setFilters({ ...filters, min_price: e.target.value })}
                      placeholder="0"
                      className="field"
                    />
                  </label>
                  <label className="filter-field">
                    <span>Max price (₹)</span>
                    <input
                      aria-label="Max price"
                      type="number"
                      min="0"
                      value={filters.max_price}
                      onChange={(e) => setFilters({ ...filters, max_price: e.target.value })}
                      placeholder="Any"
                      className="field"
                    />
                  </label>
                </div>
                <div className="filter-actions">
                  {hasActiveFilters && (
                    <button type="button" className="button button-outline" onClick={clearFilters}>
                      Reset filters
                    </button>
                  )}
                  <button type="submit" className="button button-dark">
                    Apply filters <ArrowUpRight size={15} />
                  </button>
                </div>
              </form>
            )}

            {showCreate && (
              <form onSubmit={createEvent} className="create-panel">
                <div className="panel-heading">
                  <h3>Add to the lineup</h3>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setShowCreate(false)}
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="form-grid">
                  <input name="event_code" required placeholder="Event code" className="field" />
                  <input name="name" required placeholder="Event name" className="field" />
                  <input name="venue" required placeholder="Venue" className="field" />
                  <input
                    name="category"
                    list="event-categories"
                    required
                    placeholder="Category"
                    className="field"
                  />
                  <datalist id="event-categories">
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  <input name="starts_at" type="datetime-local" required className="field" />
                  <input
                    name="ticket_price"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="Ticket price (₹)"
                    className="field"
                  />
                  <input
                    name="seats_available"
                    type="number"
                    min="0"
                    step="1"
                    required
                    placeholder="Available seats"
                    className="field"
                  />
                  <button type="submit" className="button button-dark">
                    Publish event <ArrowUpRight size={16} />
                  </button>
                </div>
              </form>
            )}

            {error && (
              <div className="alert alert-error">
                {error}
                <button onClick={() => setError("")}>
                  <X size={16} />
                </button>
              </div>
            )}
            {notice && (
              <div className="alert alert-success">
                <Check size={16} />
                {notice}
                <button onClick={() => setNotice("")}>
                  <X size={16} />
                </button>
              </div>
            )}

            <div className="section-heading">
              <div>
                <p className="eyebrow muted-eyebrow">DON&apos;T MISS OUT</p>
                <h2>Coming up</h2>
              </div>
              <span className="result-count">
                {upcoming.length.toString().padStart(2, "0")} EVENTS
              </span>
            </div>

            {upcoming.length ? (
              <div className="event-grid">
                {upcoming.map((event, i) => {
                  const d = dateParts(event.starts_at);
                  const sold = event.seats_available === 0;
                  const started = new Date(event.starts_at) <= new Date();
                  return (
                    <article className="event-card" key={event.id}>
                      <div className={`event-art ${palettes[i % palettes.length]}`}>
                        <div className="date-ticket">
                          <strong>{d.day}</strong>
                          <span>{d.month}</span>
                        </div>
                        <span className="art-category">{event.category}</span>
                        <span className="art-index">
                          Nº {(i + 1).toString().padStart(2, "0")} · {event.event_code}
                        </span>
                        <div className="art-shape" />
                      </div>
                      <div className="event-details">
                        <div className="event-topline">
                          <span className="event-kicker">LIVE / IN PERSON</span>
                          {sold ? (
                            <span className="availability sold">SOLD OUT</span>
                          ) : (
                            <span className="availability">{event.seats_available} LEFT</span>
                          )}
                        </div>
                        <h3>{event.name}</h3>
                        <div className="event-meta">
                          <span>
                            <CalendarDays size={15} />
                            {d.full}
                          </span>
                          <span>
                            <MapPin size={15} />
                            {event.venue}
                          </span>
                        </div>
                        <div className="event-bottom">
                          <div>
                            <span className="price-label">TICKETS FROM</span>
                            <strong>{money(event.ticket_price)}</strong>
                          </div>
                          <button
                            disabled={sold || started}
                            onClick={() => {
                              setSelected(event);
                              setQuantity(1);
                              setError("");
                            }}
                            className="book-button"
                          >
                            Book <ArrowUpRight size={16} />
                          </button>
                        </div>
                        {user.role === "admin" && (
                          <div className="admin-tools">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEvent(event);
                                setError("");
                              }}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSeatsEvent(event);
                                setExtraSeats(50);
                                setError("");
                              }}
                            >
                              <Armchair size={13} /> Add seats
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeletingEvent(event);
                                setError("");
                              }}
                            >
                              <Trash2 size={13} /> Remove
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                <Ticket size={25} />
                <h3>Nothing on the calendar just yet.</h3>
                <p>Try another search, or check back soon.</p>
              </div>
            )}
          </>
        ) : (
          <>
            <section className="intro-row bookings-intro">
              <div>
                <p className="eyebrow muted-eyebrow">YOUR PLANS, ALL IN ONE PLACE</p>
                <h1>
                  Good things <em>ahead.</em>
                </h1>
                <p className="intro-copy">
                  Your tickets and the moments they&apos;re attached to.
                </p>
              </div>
            </section>
            {error && (
              <div className="alert alert-error">
                {error}
                <button onClick={() => setError("")}>
                  <X size={16} />
                </button>
              </div>
            )}
            {notice && (
              <div className="alert alert-success">
                <Check size={16} />
                {notice}
                <button onClick={() => setNotice("")}>
                  <X size={16} />
                </button>
              </div>
            )}
            {bookings.length ? (
              <div className="booking-list">
                {bookings.map((b) => {
                  const d = dateParts(b.event.starts_at);
                  const canCancel =
                    b.status === "confirmed" && new Date(b.event.starts_at) > new Date();
                  return (
                    <article className="booking-card" key={b.id}>
                      <div className="booking-date">
                        <strong>{d.day}</strong>
                        <span>{d.month}</span>
                      </div>
                      <div className="booking-main">
                        <span className="event-kicker">
                          BOOKING Nº {String(b.id).slice(0, 8).toUpperCase()}
                        </span>
                        <h3>{b.event.name}</h3>
                        <p>
                          {d.full} <span>·</span> {b.event.venue}
                        </p>
                        <div className="booking-facts">
                          <span>{b.tickets} ticket(s)</span>
                          <span>{money(b.total_price)}</span>
                          <span
                            className={
                              b.status === "confirmed" ? "status-confirmed" : "status-cancelled"
                            }
                          >
                            {b.status}
                          </span>
                        </div>
                      </div>
                      {canCancel && (
                        <button className="cancel-button" onClick={() => cancel(b.id)}>
                          Cancel
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                <Ticket size={25} />
                <h3>Your next night out is waiting.</h3>
                <p>Head to Discover and find something worth booking.</p>
                <button className="button button-dark" onClick={() => setPage("events")}>
                  Explore events <ArrowUpRight size={16} />
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="site-footer">
        <span className="wordmark">
          encore<span className="wordmark-period">.</span>
        </span>
        <span>Make a plan. Make a memory.</span>
        <span>© 2026 ENCORE EVENTS</span>
      </footer>

      {selected && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          <section className="booking-modal">
            <button className="modal-close" onClick={() => setSelected(null)}>
              <X size={18} />
            </button>
            <p className="eyebrow muted-eyebrow">MAKE IT A NIGHT</p>
            <h2>{selected.name}</h2>
            <p className="modal-meta">
              <CalendarDays size={15} />
              {dateParts(selected.starts_at).full}
            </p>
            <p className="modal-meta">
              <MapPin size={15} />
              {selected.venue}
            </p>
            <div className="quantity-row">
              <div>
                <span className="price-label">TICKETS</span>
                <strong>
                  {money(selected.ticket_price)} <small>/ each</small>
                </strong>
              </div>
              <div className="quantity-control">
                <button
                  type="button"
                  aria-label="Decrease tickets"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                >
                  −
                </button>
                <input
                  aria-label="Ticket count"
                  type="number"
                  min={1}
                  max={selected.seats_available}
                  step={1}
                  value={quantity}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!Number.isNaN(val)) {
                      setQuantity(Math.max(1, Math.min(selected.seats_available, val)));
                    }
                  }}
                  className="quantity-input"
                />
                <button
                  type="button"
                  aria-label="Increase tickets"
                  disabled={quantity >= selected.seats_available}
                  onClick={() => setQuantity(Math.min(selected.seats_available, quantity + 1))}
                >
                  +
                </button>
              </div>
            </div>
            <div className="total-row">
              <span>Total</span>
              <strong>{money(selected.ticket_price * quantity)}</strong>
            </div>
            <button type="button" className="button button-dark full-button" onClick={book}>
              Confirm booking <ArrowUpRight size={17} />
            </button>
            <p className="modal-footnote">
              {selected.seats_available} seats currently available. You can cancel before the event
              begins.
            </p>
          </section>
        </div>
      )}

      {editingEvent && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setEditingEvent(null)}
        >
          <form className="booking-modal" onSubmit={saveEditEvent}>
            <button
              type="button"
              className="modal-close"
              onClick={() => setEditingEvent(null)}
            >
              <X size={18} />
            </button>
            <p className="eyebrow muted-eyebrow">ADMIN · UPDATE EVENT</p>
            <h2>Edit event</h2>
            <div className="modal-form-stack">
              <input
                name="event_code"
                defaultValue={editingEvent.event_code}
                required
                placeholder="Event code"
                className="field"
              />
              <input
                name="name"
                defaultValue={editingEvent.name}
                required
                placeholder="Event name"
                className="field"
              />
              <input
                name="venue"
                defaultValue={editingEvent.venue}
                required
                placeholder="Venue"
                className="field"
              />
              <input
                name="category"
                list="event-categories"
                defaultValue={editingEvent.category}
                required
                placeholder="Category"
                className="field"
              />
              <input
                name="starts_at"
                type="datetime-local"
                defaultValue={toLocalInputValue(editingEvent.starts_at)}
                required
                className="field"
              />
              <input
                name="ticket_price"
                type="number"
                min="0"
                step="0.01"
                defaultValue={editingEvent.ticket_price}
                required
                placeholder="Ticket price (₹)"
                className="field"
              />
              <input
                name="seats_available"
                type="number"
                min="0"
                step="1"
                defaultValue={editingEvent.seats_available}
                required
                placeholder="Available seats"
                className="field"
              />
            </div>
            <button type="submit" className="button button-dark full-button">
              Save changes <ArrowUpRight size={17} />
            </button>
          </form>
        </div>
      )}

      {seatsEvent && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setSeatsEvent(null)}
        >
          <form className="booking-modal" onSubmit={submitAddSeats}>
            <button type="button" className="modal-close" onClick={() => setSeatsEvent(null)}>
              <X size={18} />
            </button>
            <p className="eyebrow muted-eyebrow">ADMIN · INVENTORY</p>
            <h2>Add seats</h2>
            <p className="modal-meta">
              {seatsEvent.name} · currently {seatsEvent.seats_available} available
            </p>
            <input
              aria-label="Additional seats"
              type="number"
              min="1"
              step="1"
              required
              value={extraSeats}
              onChange={(e) => setExtraSeats(e.target.value)}
              className="field"
            />
            <button type="submit" className="button button-dark full-button">
              Add seats <ArrowUpRight size={17} />
            </button>
          </form>
        </div>
      )}

      {deletingEvent && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setDeletingEvent(null)}
        >
          <section className="booking-modal">
            <button
              type="button"
              className="modal-close"
              onClick={() => setDeletingEvent(null)}
            >
              <X size={18} />
            </button>
            <p className="eyebrow muted-eyebrow">ADMIN · REMOVE EVENT</p>
            <h2>Remove &ldquo;{deletingEvent.name}&rdquo;?</h2>
            <p className="modal-footnote" style={{ textAlign: "left", marginBottom: 20 }}>
              This permanently removes the event from the lineup if it has no booking history.
            </p>
            <div className="filter-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={() => setDeletingEvent(null)}
              >
                Keep event
              </button>
              <button type="button" className="button button-dark" onClick={confirmDeleteEvent}>
                Confirm remove
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
