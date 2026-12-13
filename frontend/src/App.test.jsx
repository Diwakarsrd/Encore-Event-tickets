import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import App from "./App";

const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

function mockFetch(routes) {
  return vi.fn((url, options = {}) => {
    const path = String(url).replace("http://localhost:8000", "");
    const method = (options.method || "GET").toUpperCase();
    const key = `${method} ${path.split("?")[0]}`;
    const handler = routes[key];
    if (!handler) {
      return Promise.resolve({
        ok: false,
        status: 404,
        json: async () => ({ detail: `Unhandled ${key}` }),
      });
    }
    const result = typeof handler === "function" ? handler(url, options) : handler;
    return Promise.resolve({
      ok: true,
      status: 200,
      json: async () => result,
    });
  });
}

describe("Encore", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("shows sign-in screen when no token exists and toggles to register", () => {
    render(<App />);
    expect(screen.getByText("Good to have you back")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    expect(screen.getByPlaceholderText("e.g. Alex Morgan")).toBeInTheDocument();
  });

  it("renders upcoming events, disables Book on sold-out events, and supports search filters", async () => {
    localStorage.setItem("token", "fake-jwt");
    const fetchMock = mockFetch({
      "GET /api/auth/me": { id: 1, email: "u@example.com", full_name: "Ada", role: "user" },
      "GET /api/events": [
        {
          id: 1,
          event_code: "CON-1",
          name: "Jazz Night",
          venue: "Blue Note",
          category: "concert",
          starts_at: futureDate,
          ticket_price: 500,
          seats_available: 12,
        },
        {
          id: 2,
          event_code: "SO-1",
          name: "Sold Out Show",
          venue: "Arena",
          category: "sports",
          starts_at: futureDate,
          ticket_price: 800,
          seats_available: 0,
        },
      ],
      "GET /api/events/search": [],
    });
    globalThis.fetch = fetchMock;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Jazz Night")).toBeInTheDocument();
      expect(screen.getByText("Sold Out Show")).toBeInTheDocument();
    });

    const bookButtons = screen.getAllByRole("button", { name: /^Book$/i });
    expect(bookButtons).toHaveLength(2);
    expect(bookButtons[0]).not.toBeDisabled();
    expect(bookButtons[1]).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Add event/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Filters/i }));
    fireEvent.change(screen.getByLabelText("Filter by category"), { target: { value: "concert" } });
    fireEvent.click(screen.getByRole("button", { name: /Apply filters/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/events/search?category=concert"),
        expect.any(Object)
      );
    });
  });

  it("lets a user book tickets and cancel from My Bookings, and shows admin tools for admins", async () => {
    localStorage.setItem("token", "admin-jwt");
    let currentSeats = 5;
    let bookingCancelled = false;

    const fetchMock = mockFetch({
      "GET /api/auth/me": { id: 1, email: "admin@example.com", full_name: "Admin", role: "admin" },
      "GET /api/events": () => [
        {
          id: 10,
          event_code: "ADM-1",
          name: "Tech Summit",
          venue: "Expo Hall",
          category: "conference",
          starts_at: futureDate,
          ticket_price: 1000,
          seats_available: currentSeats,
        },
      ],
      "POST /api/events/10/book": () => {
        currentSeats -= 2;
        return { id: 99, event_id: 10, tickets: 2, total_price: 2000, booked_at: futureDate, status: "confirmed" };
      },
      "GET /api/bookings/me": () => [
        {
          id: 99,
          event_id: 10,
          tickets: 2,
          total_price: 2000,
          booked_at: futureDate,
          status: bookingCancelled ? "cancelled" : "confirmed",
          event: {
            id: 10,
            event_code: "ADM-1",
            name: "Tech Summit",
            venue: "Expo Hall",
            category: "conference",
            starts_at: futureDate,
            ticket_price: 1000,
            seats_available: currentSeats,
          },
        },
      ],
      "POST /api/bookings/99/cancel": () => {
        bookingCancelled = true;
        currentSeats += 2;
        return { id: 99, event_id: 10, tickets: 2, total_price: 2000, booked_at: futureDate, status: "cancelled" };
      },
    });
    globalThis.fetch = fetchMock;

    render(<App />);

    await waitFor(() => expect(screen.getByText("Tech Summit")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Add event/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Add seats/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Book$/i }));
    fireEvent.click(screen.getByLabelText("Increase tickets"));
    expect(screen.getByText("₹2,000")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Confirm booking/i }));

    await waitFor(() => expect(screen.getByText(/Your tickets are confirmed/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "My Bookings" }));
    await waitFor(() => expect(screen.getByText("2 ticket(s)")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByText(/Booking cancelled and seats returned/i)).toBeInTheDocument());
  });
});