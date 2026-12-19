import { useCallback, useEffect, useState } from "react";

export interface Reply<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
}

/** Calls the members API with the session cookie. Never throws: network errors come back as status 0. */
export async function call<T = unknown>(
  path: string,
  method = "GET",
  body?: Record<string, unknown>,
): Promise<Reply<T>> {
  try {
    const r = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await r.json().catch(() => ({}))) as T;
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: {} as T };
  }
}

/** Turns a failed reply into a message the user can act on. */
export function failure(r: Reply, fallback = "Something went wrong. Please try again."): string {
  if (r.status === 0) return "Could not reach the server. Please try again.";
  const { error } = r.data as { error?: string };
  return (r.status === 400 || r.status === 409) && error ? error : fallback;
}

/** Loads a list from an authenticated endpoint; `reload` refetches. */
export function useAuthList<T>(path: string | null) {
  const [data, setData] = useState<T[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    void call<T[]>(path).then((r) => {
      if (!live) return;
      if (r.ok) {
        setData(r.data);
        setFailed(false);
      } else setFailed(true);
    });
    return () => {
      live = false;
    };
  }, [path, n]);
  const reload = useCallback(() => setN((v) => v + 1), []);
  return { data, failed, reload };
}
