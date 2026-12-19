import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "../components/ui/Button";
import { postJson } from "./api";
import { Turnstile } from "./Turnstile";

interface ApiFormProps {
  endpoint: string;
  submitLabel: string;
  success: string;
  children: ReactNode;
}

/** A form that POSTs its fields as JSON and reports the outcome. Includes a spam honeypot. */
export function ApiForm({ endpoint, submitLabel, success, children }: ApiFormProps) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const [captcha, setCaptcha] = useState(0);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body: Record<string, unknown> = {};
    new FormData(form).forEach((v, k) => (body[k] = v));
    form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((c) => {
      body[c.name] = c.checked;
    });
    setState("sending");
    setError("");
    const err = await postJson(endpoint, body);
    setCaptcha((n) => n + 1); // tokens are single-use: get a fresh challenge
    if (err) {
      setError(err);
      setState("idle");
    } else {
      form.reset();
      setState("sent");
    }
  };

  return (
    <form className="flex w-full flex-col gap-[18px]" onSubmit={onSubmit}>
      {children}
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <input type="text" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <Turnstile key={captcha} />
      <Button type="submit" size="lg" className="h-[52px]" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : submitLabel}
      </Button>
      <p role="status" className="min-h-[1.5rem] text-sm">
        {error || (state === "sent" ? success : "")}
      </p>
    </form>
  );
}
