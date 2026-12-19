import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { Section } from "../components/ui/Section";

type Table = "events" | "pitches" | "hall_requests" | "members";
type Row = Record<string, string | number | null>;
type Pending = Record<Table, Row[]>;

const TOKEN_KEY = "vw-admin-token";
const store = {
  get: () => {
    try {
      return sessionStorage.getItem(TOKEN_KEY) ?? "";
    } catch {
      return "";
    }
  },
  set: (v: string) => {
    try {
      v ? sessionStorage.setItem(TOKEN_KEY, v) : sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage unavailable: the token just won't persist */
    }
  },
};

const sections: { table: Table; title: string; fields: [string, string][] }[] = [
  {
    table: "hall_requests",
    title: "Hall requests",
    fields: [
      ["kind", "Type"],
      ["date", "Date"],
      ["start_time", "From"],
      ["end_time", "To"],
      ["attendees", "Attendees"],
      ["list_publicly", "List publicly"],
      ["details", "Details"],
      ["name", "Name"],
      ["contact", "Contact"],
    ],
  },
  {
    table: "events",
    title: "Community events",
    fields: [
      ["kind", "Type"],
      ["starts_at", "Starts"],
      ["ends_at", "Ends"],
      ["capacity", "Capacity"],
      ["description", "Description"],
      ["host_name", "Host"],
      ["host_contact", "Contact"],
    ],
  },
  {
    table: "members",
    title: "Membership requests",
    fields: [["email", "Email"]],
  },
  {
    table: "pitches",
    title: "Pitches",
    fields: [
      ["summary", "Idea"],
      ["looking_for", "Looking for"],
      ["name", "Name"],
      ["contact", "Contact"],
    ],
  },
];

export function Admin() {
  const [token, setToken] = useState(store.get);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const call = useCallback(
    async (path: string, method = "GET") => {
      const r = await fetch(path, { method, headers: { Authorization: `Bearer ${token}` } });
      if (r.status === 401) throw new Error("Wrong token.");
      if (!r.ok) throw new Error("Request failed. Please try again.");
      return (await r.json()) as Pending;
    },
    [token],
  );

  const load = useCallback(async () => {
    try {
      setPending(await call("/api/admin/pending"));
      setError("");
    } catch (e) {
      setPending(null);
      setError(e instanceof Error ? e.message : "Request failed.");
      if (e instanceof Error && e.message === "Wrong token.") {
        store.set("");
        setToken("");
      }
    }
  }, [call]);

  useEffect(() => {
    document.title = "Admin | Volition Workspaces";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
  }, []);

  useEffect(() => {
    if (token) void load();
  }, [token, load]);

  const decide = async (table: Table, id: number, action: "approve" | "reject") => {
    setBusy(`${table}-${id}`);
    try {
      await call(`/api/admin/${table}/${id}/${action}`, "POST");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(null);
    }
  };

  const signIn = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const t = String(new FormData(e.currentTarget).get("token") ?? "").trim();
    store.set(t);
    setToken(t);
  };

  if (!token) {
    return (
      <Section>
        <form className="flex max-w-[420px] flex-col gap-[18px]" onSubmit={signIn}>
          <h1 className="heading-section">Admin</h1>
          <FormField id="a-token" label="Admin token" name="token" type="password" required />
          <Button type="submit" variant="dark">
            Sign in
          </Button>
          <p role="alert" className="min-h-[1.5rem] text-sm">
            {error}
          </p>
        </form>
      </Section>
    );
  }

  return (
    <Section>
      <div className="flex flex-col gap-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="heading-section">Review queue</h1>
          <div className="flex gap-3">
            <Button variant="dark" onClick={() => void load()}>
              Refresh
            </Button>
            <Button
              variant="dark"
              onClick={() => {
                store.set("");
                setToken("");
                setPending(null);
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        {pending === null && !error && <p role="status">Loading…</p>}
        {pending &&
          sections.map(({ table, title, fields }) => (
            <section key={table} aria-labelledby={`h-${table}`} className="flex flex-col gap-4">
              <h2 id={`h-${table}`} className="heading-card">
                {title} ({pending[table].length})
              </h2>
              {pending[table].length === 0 && <p className="text-ink/70">Nothing pending.</p>}
              {pending[table].map((row) => {
                const id = Number(row.id);
                const disabled = busy === `${table}-${id}`;
                return (
                  <article
                    key={id}
                    className="flex flex-col gap-3 rounded-card border border-ink bg-ivory-card p-5"
                  >
                    <h3 className="font-semibold">{row.title}</h3>
                    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[9rem_1fr]">
                      {fields
                        .filter(([k]) => row[k] !== null && row[k] !== "")
                        .map(([k, label]) => (
                          <div key={k} className="contents">
                            <dt className="font-semibold">{label}</dt>
                            <dd className="whitespace-pre-line break-words">
                              {k === "list_publicly" ? (row[k] ? "Yes" : "No") : String(row[k])}
                            </dd>
                          </div>
                        ))}
                    </dl>
                    <div className="flex gap-3 pt-1">
                      <Button disabled={disabled} onClick={() => void decide(table, id, "approve")}>
                        Approve
                      </Button>
                      <Button
                        variant="dark"
                        disabled={disabled}
                        onClick={() => void decide(table, id, "reject")}
                      >
                        Reject
                      </Button>
                    </div>
                  </article>
                );
              })}
            </section>
          ))}
      </div>
    </Section>
  );
}
