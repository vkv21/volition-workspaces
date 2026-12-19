export const eventKinds = [
  { id: "hackathon", label: "Hackathon" },
  { id: "workshop", label: "Workshop" },
  { id: "meetup", label: "Meetup" },
  { id: "talk", label: "Talk" },
  { id: "other", label: "Other" },
] as const;

export type EventKind = (typeof eventKinds)[number]["id"];

export const HALL_MIN = 10;
export const HALL_MAX = 20;

export interface PublicEvent {
  id: number;
  title: string;
  description: string;
  kind: EventKind;
  starts_at: string;
  ends_at: string | null;
  host_name: string;
  capacity: number | null;
  /** Number of members attending. */
  going: number;
}

export interface PublicPitch {
  id: number;
  name: string;
  title: string;
  summary: string;
  looking_for: string | null;
}

/** Bookable rooms. Add an entry here to open another room to members. */
export const rooms = [{ id: "hall", name: "Community hall", capacity: HALL_MAX }] as const;
export type RoomId = (typeof rooms)[number]["id"];

export interface Me {
  id: number;
  email: string;
  name: string;
}

export interface Booking {
  id: number;
  room_id: RoomId;
  title: string;
  kind: EventKind;
  date: string;
  start_time: string;
  end_time: string;
  attendees: number;
  list_publicly: number;
  status: "confirmed" | "cancelled";
}

export interface Busy {
  start_time: string;
  end_time: string;
}
