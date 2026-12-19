import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { FormField, Select, TextArea } from "../components/ui/FormField";
import { formatWhen } from "../events/api";
import { eventKinds, rooms, type Booking, type Busy, type PublicEvent } from "../events/types";
import { call, failure, useAuthList } from "./api";

const kindLabel = (id: string) => eventKinds.find((k) => k.id === id)?.label ?? id;
const roomName = (id: string) => rooms.find((r) => r.id === id)?.name ?? id;
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const day = (iso: string) =>
  new Date(`${iso}T00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

export function Dashboard({ onChange }: { onChange: () => void }) {
  // Bumped after a booking so both lists refetch.
  const [version, setVersion] = useState(0);
  return (
    <div className="flex flex-col gap-14">
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <BookRoom onBooked={() => setVersion((v) => v + 1)} version={version} />
        <MyBookings version={version} onChange={() => setVersion((v) => v + 1)} />
      </div>
      <MemberEvents version={version} onUnauthorized={onChange} />
    </div>
  );
}

function BookRoom({ onBooked, version }: { onBooked: () => void; version: number }) {
  const [room, setRoom] = useState<string>(rooms[0].id);
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState<Busy[] | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const capacity = rooms.find((r) => r.id === room)?.capacity ?? 20;

  useEffect(() => {
    if (!date) return;
    let live = true;
    setBusy(null);
    void call<Busy[]>(`/api/rooms/availability?room=${room}&date=${date}`).then((r) => {
      if (live) setBusy(r.ok ? r.data : []);
    });
    return () => {
      live = false;
    };
  }, [room, date, version]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body: Record<string, unknown> = Object.fromEntries(new FormData(form).entries());
    body.list_publicly = form.querySelector<HTMLInputElement>('[name="list_publicly"]')?.checked;
    setSending(true);
    setMessage(null);
    const r = await call("/api/members/bookings", "POST", body);
    setSending(false);
    if (r.ok) {
      setMessage({ ok: true, text: "Booked. Your room is confirmed." });
      form.reset();
      setDate(today());
      onBooked();
    } else setMessage({ ok: false, text: failure(r) });
  };

  return (
    <section aria-labelledby="book-h" className="flex flex-col gap-5">
      <h2 id="book-h" className="heading-section text-midnight">
        Book a room
      </h2>
      <p className="body-base text-ink/80">
        Pick a free time and it's yours straight away. Hold a public event and other members can
        RSVP.
      </p>
      <form className="flex max-w-[520px] flex-col gap-[18px]" onSubmit={submit}>
        {rooms.length > 1 ? (
          <Select
            id="b-room"
            label="Room"
            name="room_id"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} (up to {r.capacity})
              </option>
            ))}
          </Select>
        ) : (
          <input type="hidden" name="room_id" value={room} />
        )}
        <FormField
          id="b-date"
          label="Date"
          name="date"
          type="date"
          min={today()}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
        <p role="status" className="rounded-control bg-mist px-3.5 py-2.5 text-sm">
          {busy === null
            ? "Checking availability…"
            : busy.length === 0
              ? `${roomName(room)} is free all day.`
              : `Already booked: ${busy.map((b) => `${b.start_time}–${b.end_time}`).join(", ")}`}
        </p>
        <div className="grid grid-cols-2 gap-4">
          <FormField id="b-start" label="Starts" name="start_time" type="time" required />
          <FormField id="b-end" label="Ends" name="end_time" type="time" required />
        </div>
        <FormField id="b-title" label="Event name" name="title" required maxLength={120} />
        <Select id="b-kind" label="Type of event" name="kind" required defaultValue="meetup">
          {eventKinds.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </Select>
        <FormField
          id="b-n"
          label={`Expected attendees (max ${capacity})`}
          name="attendees"
          type="number"
          min={1}
          max={capacity}
          required
        />
        <TextArea id="b-desc" label="Description (optional)" name="description" maxLength={2000} />
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="list_publicly" className="mt-1 h-4 w-4" />
          <span>List this as a public event so members can RSVP.</span>
        </label>
        <Button type="submit" size="lg" className="h-[52px]" disabled={sending}>
          {sending ? "Booking…" : "Book the room"}
        </Button>
        <p role="status" className="min-h-[1.5rem] text-sm">
          {message?.text}
        </p>
      </form>
    </section>
  );
}

function MyBookings({ version, onChange }: { version: number; onChange: () => void }) {
  const { data, failed, reload } = useAuthList<Booking>("/api/members/bookings");
  const [error, setError] = useState("");
  useEffect(reload, [version, reload]);

  const cancel = async (id: number) => {
    if (!window.confirm("Cancel this booking?")) return;
    const r = await call(`/api/members/bookings/${id}/cancel`, "POST");
    if (r.ok) {
      setError("");
      onChange();
    } else setError(failure(r));
  };

  return (
    <section aria-labelledby="mine-h" className="flex flex-col gap-5">
      <h2 id="mine-h" className="heading-section text-midnight">
        Your bookings
      </h2>
      {failed ? (
        <p role="alert">Your bookings could not be loaded. Please try again.</p>
      ) : data === null ? (
        <p role="status">Loading…</p>
      ) : data.length === 0 ? (
        <p className="text-ink/70">No upcoming bookings.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {data.map((b) => (
            <li key={b.id}>
              <Card>
                <p className="eyebrow text-midnight">
                  {roomName(b.room_id)} · {kindLabel(b.kind)}
                </p>
                <h3 className="heading-card">{b.title}</h3>
                <p className="text-sm font-semibold">
                  {day(b.date)}, {b.start_time}–{b.end_time}
                </p>
                <p className="text-sm text-ink/70">
                  {b.attendees} expected · {b.list_publicly ? "Public event" : "Private"}
                </p>
                <div className="pt-2">
                  <Button variant="dark" onClick={() => void cancel(b.id)}>
                    Cancel booking
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function MemberEvents({
  version,
  onUnauthorized,
}: {
  version: number;
  onUnauthorized: () => void;
}) {
  const events = useAuthList<PublicEvent>("/api/events");
  const mine = useAuthList<number>("/api/members/rsvps");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    events.reload();
    mine.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const going = new Set(mine.data ?? []);

  const toggle = async (ev: PublicEvent) => {
    setPending(ev.id);
    setError("");
    const r = await call(
      `/api/members/events/${ev.id}/${going.has(ev.id) ? "unrsvp" : "rsvp"}`,
      "POST",
    );
    setPending(null);
    if (r.status === 401) return onUnauthorized();
    if (!r.ok) setError(failure(r));
    events.reload();
    mine.reload();
  };

  return (
    <section aria-labelledby="ev-h" className="flex flex-col gap-5">
      <h2 id="ev-h" className="heading-section text-midnight">
        Events you can attend
      </h2>
      {events.failed ? (
        <p role="alert">Events could not be loaded. Please try again.</p>
      ) : events.data === null ? (
        <p role="status">Loading…</p>
      ) : events.data.length === 0 ? (
        <p className="text-ink/70">Nothing scheduled yet.</p>
      ) : (
        <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {events.data.map((ev) => {
            const isGoing = going.has(ev.id);
            const full = ev.capacity !== null && ev.going >= ev.capacity && !isGoing;
            return (
              <li key={ev.id} className="flex">
                <Card className="w-full">
                  <p className="eyebrow text-midnight">{kindLabel(ev.kind)}</p>
                  <h3 className="heading-card">{ev.title}</h3>
                  <p className="text-sm font-semibold">{formatWhen(ev.starts_at, ev.ends_at)}</p>
                  <p className="body-base whitespace-pre-line">{ev.description}</p>
                  <p className="mt-auto pt-2 text-sm text-ink/70">
                    Hosted by {ev.host_name} · {ev.going}
                    {ev.capacity ? ` of ${ev.capacity}` : ""} going
                  </p>
                  <Button
                    variant={isGoing ? "dark" : "primary"}
                    disabled={full || pending === ev.id}
                    onClick={() => void toggle(ev)}
                    aria-pressed={isGoing}
                  >
                    {isGoing ? "Going ✓ (cancel)" : full ? "Full" : "Attend"}
                  </Button>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
