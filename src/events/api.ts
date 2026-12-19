import { useEffect, useState } from "react";

export function useApiList<T>(path: string) {
  const [data, setData] = useState<T[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    fetch(path, { signal: ctl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<T[]>) : Promise.reject()))
      .then(setData)
      .catch((e) => e?.name !== "AbortError" && setFailed(true));
    return () => ctl.abort();
  }, [path]);
  return { data, failed };
}

/** POSTs a JSON body; resolves to null on success or an error message to show the user. */
export async function postJson(path: string, body: Record<string, unknown>) {
  try {
    const r = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (r.ok) return null;
    const { error } = (await r.json().catch(() => ({}))) as { error?: string };
    return r.status === 400 && error
      ? `Please check the form: ${error}.`
      : "Something went wrong. Please try again.";
  } catch {
    return "Could not reach the server. Please try again.";
  }
}

export function formatWhen(startsAt: string, endsAt: string | null) {
  const s = new Date(startsAt);
  const date = s.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const t = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const sameDay = endsAt && endsAt.slice(0, 10) === startsAt.slice(0, 10);
  if (endsAt && !sameDay) {
    const e = new Date(endsAt);
    return `${date}, ${t(s)} to ${e.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${t(e)}`;
  }
  return `${date}, ${t(s)}${endsAt ? ` to ${t(new Date(endsAt))}` : ""}`;
}
