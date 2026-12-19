// ─────────────────────────────────────────────────────────────────────────
// EDIT THIS FILE to change what the "Offices and desks" section offers.
//
//  • Add / remove / reorder an option  → edit the `options` array of a space type.
//  • Change a price                    → edit `monthly` (₹ per month, keyed by term in months).
//  • Add a photo                       → drop the file in /public/offices/ and set
//                                        image: "/offices/your-file.jpg". Without one,
//                                        a floor-plan illustration is shown instead.
//  • Add a term (e.g. 6 months)        → add it to the type's `terms`, then add a
//                                        matching key to each option's `monthly`.
//
// Prices below are PLACEHOLDERS: replace with your real rates.
// ─────────────────────────────────────────────────────────────────────────

export interface Term {
  months: number;
  label: string;
}

/** How the placeholder floor plan is drawn when an option has no photo. */
export type Layout = "open" | "reserved" | "cabin" | "office";

export interface Option {
  id: string;
  name: string;
  /** One line shown on the option card and under the photo. */
  tagline: string;
  /** Short label such as "1 person" or "6–8 people". */
  capacity: string;
  /** Used to draw the placeholder floor plan. */
  seats: number;
  layout: Layout;
  /** Path under /public, e.g. "/offices/cabin.jpg". Optional. */
  image?: string;
  imageAlt: string;
  features: string[];
  /** ₹ per month for each term, keyed by months. */
  monthly: Record<number, number>;
  /** Optional ribbon, e.g. "Most popular". */
  badge?: string;
}

export interface SpaceType {
  id: "solo" | "group";
  label: string;
  /** Small text under the switch label. */
  sublabel: string;
  /** Shown above the options. */
  intro: string;
  terms: Term[];
  /** Optional team-size filter. `max` is the headcount the chip stands for. */
  sizes?: { label: string; max: number }[];
  options: Option[];
}

export const spaceTypes: SpaceType[] = [
  {
    id: "solo",
    label: "Solo",
    sublabel: "Just you",
    intro: "A desk or cabin for one person. Month to month, no lock-in.",
    terms: [{ months: 1, label: "Monthly" }],
    options: [
      {
        id: "basic",
        name: "Basic",
        tagline: "Any free seat in the shared hall.",
        capacity: "1 person",
        seats: 1,
        layout: "open",
        imageAlt: "Shared hall with open hot desks",
        features: ["Hot desk, first come first served", "All amenities included"],
        monthly: { 1: 4000 },
      },
      {
        id: "deluxe",
        name: "Deluxe",
        tagline: "Your own desk, always waiting for you.",
        capacity: "1 person",
        seats: 1,
        layout: "reserved",
        badge: "Most popular",
        imageAlt: "Reserved desk with ergonomic chair",
        features: [
          "Reserved desk, same seat every day",
          "Ergonomic chair",
          "Lockable storage",
          "All amenities included",
        ],
        monthly: { 1: 6500 },
      },
      {
        id: "private-cabin",
        name: "Private cabin",
        tagline: "A closed door and a space that is only yours.",
        capacity: "1 person",
        seats: 1,
        layout: "cabin",
        imageAlt: "Private single-person cabin with a door",
        features: [
          "Enclosed cabin with a door",
          "Quiet for calls and focus",
          "Lockable storage",
          "All amenities included",
        ],
        monthly: { 1: 14000 },
      },
    ],
  },
  {
    id: "group",
    label: "Group",
    sublabel: "Your team",
    intro: "A private, managed office for your team. Pick a size and a term.",
    terms: [
      { months: 3, label: "3 months" },
      { months: 11, label: "11 months" },
    ],
    sizes: [
      { label: "Up to 3", max: 3 },
      { label: "4–6", max: 6 },
      { label: "7–8", max: 8 },
      { label: "9–10", max: 10 },
    ],
    options: [
      {
        id: "office-3",
        name: "Small office",
        tagline: "A compact office for a founding team.",
        capacity: "2–3 people",
        seats: 3,
        layout: "office",
        imageAlt: "Small private office for two to three people",
        features: [
          "Private lockable office",
          "Desks and chairs included",
          "All amenities included",
        ],
        monthly: { 3: 22000, 11: 19500 },
      },
      {
        id: "office-6a",
        name: "Team office A",
        tagline: "Room for a growing team.",
        capacity: "6–8 people",
        seats: 8,
        layout: "office",
        badge: "Most popular",
        imageAlt: "Team office for six to eight people",
        features: [
          "Private lockable office",
          "Desks and chairs included",
          "All amenities included",
        ],
        monthly: { 3: 52000, 11: 46000 },
      },
      {
        id: "office-6b",
        name: "Team office B",
        tagline: "Same size, a brighter corner.",
        capacity: "6–8 people",
        seats: 8,
        layout: "office",
        imageAlt: "Corner team office for six to eight people",
        features: [
          "Private lockable office",
          "Corner position, more daylight",
          "Desks and chairs included",
          "All amenities included",
        ],
        monthly: { 3: 58000, 11: 51000 },
      },
      {
        id: "office-10",
        name: "Large office",
        tagline: "Our biggest office, for a full team.",
        capacity: "10 people",
        seats: 10,
        layout: "office",
        imageAlt: "Large office for ten people",
        features: [
          "Private lockable office",
          "Desks and chairs included",
          "All amenities included",
        ],
        monthly: { 3: 75000, 11: 66000 },
      },
    ],
  },
];

export const pricingNote = "Indicative pricing. Contact us to confirm availability and terms.";
