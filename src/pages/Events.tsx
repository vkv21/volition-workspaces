import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { FormField, Select, TextArea } from "../components/ui/FormField";
import { Section, SectionHeader } from "../components/ui/Section";
import { ApiForm } from "../events/ApiForm";
import { formatWhen, useApiList } from "../events/api";
import {
  eventKinds,
  HALL_MAX,
  HALL_MIN,
  type PublicEvent,
  type PublicPitch,
} from "../events/types";

const kindLabel = (id: string) => eventKinds.find((k) => k.id === id)?.label ?? id;

const kindOptions = eventKinds.map((k) => (
  <option key={k.id} value={k.id}>
    {k.label}
  </option>
));

const today = () => new Date().toISOString().slice(0, 10);

export function Events() {
  return (
    <>
      <EventsHero />
      <Upcoming />
      <Hall />
      <Pitches />
      <PostEvent />
    </>
  );
}

function EventsHero() {
  return (
    <section className="bg-midnight py-14 text-ivory sm:py-20">
      <div className="container-page flex max-w-3xl flex-col gap-5">
        <p className="eyebrow text-coral">EVENTS · COMMUNITY</p>
        <h1 className="heading-display">Host it here.</h1>
        <p className="body-lead text-mist">
          Run a hackathon, workshop or meetup in our hall, pitch an idea to the community, or find
          something to join.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button href="#hall">Rent the hall</Button>
          <Button href="#pitch" variant="ghost">
            Pitch an idea
          </Button>
        </div>
      </div>
    </section>
  );
}

function Upcoming() {
  const { data, failed } = useApiList<PublicEvent>("/api/events");
  return (
    <Section id="upcoming">
      <div className="flex flex-col gap-10">
        <SectionHeader eyebrow="WHAT'S ON" title="Upcoming events">
          <p className="body-lead text-ink/80">Hosted by Volition and by our community.</p>
        </SectionHeader>
        {failed ? (
          <p role="alert">Events could not be loaded right now. Please try again later.</p>
        ) : data === null ? (
          <p role="status">Loading events…</p>
        ) : data.length === 0 ? (
          <p>
            Nothing scheduled yet.{" "}
            <a className="underline" href="#post">
              Post the first event.
            </a>
          </p>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {data.map((ev) => (
              <li key={ev.id} className="flex">
                <Card className="w-full">
                  <p className="eyebrow text-midnight">{kindLabel(ev.kind)}</p>
                  <h3 className="heading-card">{ev.title}</h3>
                  <p className="text-sm font-semibold">{formatWhen(ev.starts_at, ev.ends_at)}</p>
                  <p className="body-base whitespace-pre-line">{ev.description}</p>
                  <p className="mt-auto pt-2 text-sm text-ink/70">
                    Hosted by {ev.host_name}
                    {ev.capacity ? ` · up to ${ev.capacity} people` : ""}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}

function Hall() {
  return (
    <Section id="hall" tone="midnight">
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="flex flex-col gap-5">
          <SectionHeader eyebrow="RENT THE HALL" title="Host your event here." tone="midnight" />
          <p className="body-lead max-w-[460px] text-mist">
            Our hall fits {HALL_MIN}–{HALL_MAX} people. Good for hackathons, workshops, demo days,
            team offsites and meetups. Wi-Fi, air conditioning, drinking water and the common dining
            area are included.
          </p>
          <p className="text-mist">
            Tell us when and how many people. We confirm by phone or email and quote the price then.
            Nothing is booked until we confirm.
          </p>
        </div>
        <div className="max-w-[520px]">
          <ApiForm
            endpoint="/api/hall-requests"
            submitLabel="Request the hall"
            success="Thanks. We'll confirm availability and price shortly."
          >
            <FormField
              id="h-name"
              label="Your name"
              name="name"
              required
              maxLength={80}
              autoComplete="name"
            />
            <FormField
              id="h-contact"
              label="Phone or email"
              name="contact"
              required
              maxLength={120}
            />
            <FormField id="h-title" label="Event name" name="title" required maxLength={120} />
            <FormField id="h-date" label="Date" name="date" type="date" min={today()} required />
            <div className="grid grid-cols-2 gap-4">
              <FormField id="h-start" label="Starts" name="start_time" type="time" required />
              <FormField id="h-end" label="Ends" name="end_time" type="time" required />
            </div>
            <FormField
              id="h-n"
              label={`Expected attendees (max ${HALL_MAX})`}
              name="attendees"
              type="number"
              min={1}
              max={HALL_MAX}
              required
            />
          </ApiForm>
        </div>
      </div>
    </Section>
  );
}

function Pitches() {
  const { data } = useApiList<PublicPitch>("/api/pitches");
  return (
    <Section id="pitch" tone="mist">
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="flex flex-col gap-6">
          <SectionHeader eyebrow="IDEAS BOARD" title="Got an idea? Pitch it.">
            <p className="body-lead text-ink/80">
              Share an idea for a product, a hackathon theme or a community event, and say what help
              you are looking for. Approved pitches appear here.
            </p>
          </SectionHeader>
          {data && data.length > 0 && (
            <ul className="flex flex-col gap-4">
              {data.map((p) => (
                <li key={p.id}>
                  <Card>
                    <h3 className="heading-card">{p.title}</h3>
                    <p className="body-base whitespace-pre-line">{p.summary}</p>
                    <p className="text-sm text-ink/70">
                      {p.name}
                      {p.looking_for ? ` · Looking for: ${p.looking_for}` : ""}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="max-w-[520px]">
          <ApiForm
            endpoint="/api/pitches"
            submitLabel="Submit your pitch"
            success="Thanks. We'll review it and get in touch."
          >
            <FormField
              id="p-name"
              label="Your name"
              name="name"
              required
              maxLength={80}
              autoComplete="name"
            />
            <FormField
              id="p-contact"
              label="Phone or email (kept private)"
              name="contact"
              required
              maxLength={120}
            />
            <FormField id="p-title" label="Idea title" name="title" required maxLength={120} />
            <TextArea
              id="p-summary"
              label="What's the idea?"
              name="summary"
              required
              maxLength={2000}
            />
            <FormField
              id="p-need"
              label="What help do you need? (optional)"
              name="looking_for"
              maxLength={300}
            />
          </ApiForm>
        </div>
      </div>
    </Section>
  );
}

function PostEvent() {
  return (
    <Section id="post">
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <SectionHeader eyebrow="COMMUNITY" title="Post your own event.">
          <p className="body-lead text-ink/80">
            Running a talk, meetup or workshop? Add it to the community events list. We review every
            post before it goes live. To hold your event in our hall, use the hall request above.
          </p>
        </SectionHeader>
        <div className="max-w-[520px]">
          <ApiForm
            endpoint="/api/events"
            submitLabel="Submit event"
            success="Thanks. We'll review it and publish it soon."
          >
            <FormField id="e-title" label="Event title" name="title" required maxLength={120} />
            <Select id="e-kind" label="Type" name="kind" required defaultValue="meetup">
              {kindOptions}
            </Select>
            <TextArea
              id="e-desc"
              label="Description"
              name="description"
              required
              maxLength={2000}
            />
            <FormField
              id="e-start"
              label="Starts"
              name="starts_at"
              type="datetime-local"
              required
            />
            <FormField id="e-end" label="Ends (optional)" name="ends_at" type="datetime-local" />
            <FormField
              id="e-cap"
              label="Capacity (optional)"
              name="capacity"
              type="number"
              min={1}
              max={500}
            />
            <FormField id="e-name" label="Host name" name="host_name" required maxLength={80} />
            <FormField
              id="e-contact"
              label="Phone or email (kept private)"
              name="host_contact"
              required
              maxLength={120}
            />
          </ApiForm>
        </div>
      </div>
    </Section>
  );
}
