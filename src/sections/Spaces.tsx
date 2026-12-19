import { useState } from "react";
import { site } from "../content";
import { pricingNote, spaceTypes, type Option, type SpaceType } from "../offerings";
import { Button } from "../components/ui/Button";
import { OfficeImage } from "../components/ui/OfficeImage";
import { Section, SectionHeader } from "../components/ui/Section";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const radioInput = "peer sr-only";

interface SpacesProps {
  onEnquire: (message: string) => void;
}

export function Spaces({ onEnquire }: SpacesProps) {
  const [typeId, setTypeId] = useState<SpaceType["id"]>(spaceTypes[0].id);
  const [optionIds, setOptionIds] = useState<Record<string, string>>({});
  const [termMonths, setTermMonths] = useState<Record<string, number>>({});

  const type = spaceTypes.find((t) => t.id === typeId) ?? spaceTypes[0];
  const option = type.options.find((o) => o.id === optionIds[type.id]) ?? type.options[0];
  const months = type.terms.some((t) => t.months === termMonths[type.id])
    ? termMonths[type.id]
    : type.terms[0].months;
  const term = type.terms.find((t) => t.months === months) ?? type.terms[0];
  const monthly = option.monthly[months];

  const enquiry = `${type.label} · ${option.name} (${option.capacity}), ${term.label}: ${rupees(monthly)} per month`;

  return (
    <Section id="spaces" tone="mist">
      <SectionHeader eyebrow="OFFICES AND DESKS" title="Pick the space that fits you.">
        <p className="body-lead text-ink">{type.intro}</p>
      </SectionHeader>

      {/* 1. Solo or group */}
      <div
        role="radiogroup"
        aria-label="Who is the space for?"
        className="mt-8 grid max-w-md grid-cols-2 gap-1 rounded-card bg-ivory-card p-1 ring-1 ring-ink"
      >
        {spaceTypes.map((t) => (
          <label key={t.id} className="relative cursor-pointer">
            <input
              type="radio"
              name="space-type"
              className={radioInput}
              checked={t.id === type.id}
              onChange={() => setTypeId(t.id)}
            />
            <span className="flex min-h-[56px] flex-col items-center justify-center rounded-control px-3 py-2 text-center text-midnight transition-colors peer-checked:bg-midnight peer-checked:text-ivory peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-coral">
              <span className="font-display text-xl font-semibold">{t.label}</span>
              <span className="text-xs">{t.sublabel}</span>
            </span>
          </label>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_minmax(0,460px)] lg:items-start lg:gap-10">
        {/* 2. Options */}
        <fieldset className="flex flex-col gap-3">
          <legend className="eyebrow mb-3 text-midnight">
            Choose your {type.id === "solo" ? "desk" : "office"}
          </legend>
          {type.options.map((o) => (
            <OptionCard
              key={o.id}
              option={o}
              months={months}
              checked={o.id === option.id}
              onSelect={() => setOptionIds((s) => ({ ...s, [type.id]: o.id }))}
            />
          ))}
        </fieldset>

        {/* 3. Your plan */}
        <aside
          aria-label="Your plan"
          className="overflow-hidden rounded-card bg-midnight text-ivory lg:sticky lg:top-24"
        >
          <OfficeImage
            image={option.image}
            alt={option.imageAlt}
            seats={option.seats}
            layout={option.layout}
            className="aspect-[5/3] w-full"
          />
          <div className="flex flex-col gap-5 p-6 sm:p-7">
            <div>
              <p className="eyebrow text-coral">Your plan</p>
              <h3 className="mt-2 font-display text-3xl font-semibold">{option.name}</h3>
              <p className="mt-1 text-mist">
                {option.capacity} · {option.tagline}
              </p>
            </div>

            {type.terms.length > 1 && (
              <TermPicker
                type={type}
                option={option}
                months={months}
                onChange={(m) => setTermMonths((s) => ({ ...s, [type.id]: m }))}
              />
            )}

            <div aria-live="polite" className="border-y border-ivory/20 py-4">
              <p className="font-display text-5xl font-semibold text-coral">
                {rupees(monthly)}
                <span className="ml-2 font-sans text-base font-medium text-ivory">per month</span>
              </p>
              {months > 1 && (
                <p className="mt-2 text-sm text-mist">
                  {rupees(monthly * months)} in total over {term.label}
                </p>
              )}
            </div>

            <ul className="body-base flex flex-col gap-1.5">
              {option.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <span aria-hidden="true" className="text-coral">
                    ✓
                  </span>
                  {f}
                </li>
              ))}
            </ul>

            <Button href="#contact" size="lg" onClick={() => onEnquire(enquiry)} className="w-full">
              Enquire about {option.name}
            </Button>
          </div>
        </aside>
      </div>

      <p className="body-base mt-8 text-sm">
        {pricingNote} {site.terms}
      </p>
    </Section>
  );
}

function OptionCard({
  option,
  months,
  checked,
  onSelect,
}: {
  option: Option;
  months: number;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <label className="relative block cursor-pointer">
      <input
        type="radio"
        name="space-option"
        className={radioInput}
        checked={checked}
        onChange={onSelect}
      />
      <span className="flex items-center justify-between gap-4 rounded-card border border-ink bg-ivory-card p-5 text-ink transition-colors hover:bg-ivory peer-checked:border-midnight peer-checked:bg-midnight peer-checked:text-ivory peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-coral sm:p-6">
        <span className="flex flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-display text-xl font-semibold">{option.name}</span>
            {option.badge && (
              <span className="rounded-control bg-coral px-2 py-0.5 text-xs font-semibold text-ink">
                {option.badge}
              </span>
            )}
          </span>
          <span className="text-sm font-medium">{option.capacity}</span>
          <span className="text-sm opacity-80">{option.tagline}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-display text-2xl font-semibold">
            {rupees(option.monthly[months])}
          </span>
          <span className="block text-xs">per month</span>
        </span>
      </span>
    </label>
  );
}

function TermPicker({
  type,
  option,
  months,
  onChange,
}: {
  type: SpaceType;
  option: Option;
  months: number;
  onChange: (m: number) => void;
}) {
  const longest = Math.max(...type.terms.map((t) => t.months));
  const shortest = Math.min(...type.terms.map((t) => t.months));
  const save = Math.round((1 - option.monthly[longest] / option.monthly[shortest]) * 100);
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Term</legend>
      <div className="grid grid-cols-2 gap-1 rounded-control bg-midnight-soft p-1">
        {type.terms.map((t) => (
          <label key={t.months} className="relative cursor-pointer">
            <input
              type="radio"
              name="space-term"
              className={radioInput}
              checked={t.months === months}
              onChange={() => onChange(t.months)}
            />
            <span className="flex min-h-[44px] items-center justify-center gap-2 rounded-control px-3 text-[15px] font-medium transition-colors peer-checked:bg-ivory peer-checked:text-midnight peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-coral">
              {t.label}
              {t.months === longest && save > 0 && (
                <span className="rounded-control bg-coral px-1.5 py-0.5 text-xs font-semibold text-ink">
                  Save {save}%
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
