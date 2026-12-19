import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { Turnstile } from "../events/Turnstile";
import { call, failure } from "./api";

const notices: Record<string, string> = {
  requested: "Thanks. Your membership request is with us. We'll approve it shortly.",
  rejected: "Sorry, this membership request was not approved. Please get in touch with us.",
  "google-failed": "Google sign-in did not work. Please try again or use your email and password.",
  "google-off": "Google sign-in is not available right now. Please use your email and password.",
};

type Mode = "login" | "signup" | "forgot" | "reset";

export function AuthPanel({
  notice,
  resetToken,
  onLoggedIn,
  onResetDone,
}: {
  notice: string;
  resetToken: string;
  onLoggedIn: () => void;
  onResetDone: () => void;
}) {
  const [mode, setMode] = useState<Mode>(resetToken ? "reset" : "login");
  const [google, setGoogle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState(0);
  const [message, setMessage] = useState(notices[notice] ?? "");

  useEffect(() => {
    void call<{ google: boolean }>("/api/auth/config").then((r) =>
      setGoogle(r.ok && r.data.google),
    );
  }, []);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const body = Object.fromEntries(f.entries()) as Record<string, string>;
    if (mode === "reset") body.token = resetToken;
    setBusy(true);
    setMessage("");
    const r = await call(`/api/members/${mode}`, "POST", body);
    setBusy(false);
    setCaptcha((n) => n + 1); // tokens are single-use: get a fresh challenge
    if (mode === "forgot" || mode === "reset") {
      if (r.ok && mode === "forgot") {
        form.reset();
        setMessage("If that email belongs to a member, we've sent a link to reset the password.");
      } else if (r.ok) {
        onResetDone();
        setMode("login");
        setMessage("Password updated. Please log in with your new password.");
      } else
        setMessage(
          r.status === 429 ? "Too many attempts. Please wait a minute and try again." : failure(r),
        );
      return;
    }
    if (mode === "signup") {
      if (r.ok) {
        form.reset();
        setMessage(
          "Thanks. We'll review your request and approve it shortly. You can log in once approved.",
        );
      } else
        setMessage(
          r.status === 429 ? "Too many attempts. Please wait a minute and try again." : failure(r),
        );
    } else if (r.ok) onLoggedIn();
    else if (r.status === 403) {
      const s = (r.data as { error?: string }).error;
      setMessage(
        s === "rejected"
          ? notices.rejected
          : "Your membership request is still awaiting approval. We'll be in touch soon.",
      );
    } else if (r.status === 429)
      setMessage("Too many attempts. Please wait a minute and try again.");
    else setMessage(r.status === 401 ? "Wrong email or password." : failure(r));
  };

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => {
        setMode(m);
        setMessage("");
      }}
      className={`min-h-[44px] flex-1 rounded-control px-4 text-[15px] font-semibold focus-ring ${
        mode === m ? "bg-midnight text-ivory" : "text-midnight"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex w-full max-w-[460px] flex-col gap-5">
      {mode === "forgot" || mode === "reset" ? (
        <h2 className="heading-card">
          {mode === "forgot" ? "Forgot your password?" : "Choose a new password"}
        </h2>
      ) : (
        <div role="tablist" className="flex gap-2 rounded-control bg-mist p-1">
          {tab("login", "Log in")}
          {tab("signup", "Become a member")}
        </div>
      )}

      <form key={mode} className="flex flex-col gap-[18px]" onSubmit={submit}>
        {mode === "signup" && (
          <FormField
            id="m-name"
            label="Your name"
            name="name"
            required
            maxLength={80}
            autoComplete="name"
          />
        )}
        {mode !== "reset" && (
          <FormField
            id="m-email"
            label="Email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
          />
        )}
        {mode !== "forgot" && (
          <FormField
            id="m-password"
            label={mode === "login" ? "Password" : "New password (at least 10 characters)"}
            name="password"
            type="password"
            required
            minLength={mode === "login" ? undefined : 10}
            maxLength={200}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        )}
        <div aria-hidden="true" className="absolute -left-[9999px]">
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        {(mode === "signup" || mode === "forgot") && <Turnstile key={captcha} />}
        <Button type="submit" size="lg" className="h-[52px]" disabled={busy}>
          {busy
            ? "Please wait…"
            : {
                login: "Log in",
                signup: "Request membership",
                forgot: "Email me a link",
                reset: "Save password",
              }[mode]}
        </Button>
        {mode === "login" && (
          <button
            type="button"
            className="self-start text-sm underline focus-ring"
            onClick={() => {
              setMode("forgot");
              setMessage("");
            }}
          >
            Forgot your password?
          </button>
        )}
        {(mode === "forgot" || mode === "reset") && (
          <button
            type="button"
            className="self-start text-sm underline focus-ring"
            onClick={() => {
              if (mode === "reset") onResetDone();
              setMode("login");
              setMessage("");
            }}
          >
            Back to log in
          </button>
        )}
      </form>

      {google && (mode === "login" || mode === "signup") && (
        <>
          <p className="text-center text-sm text-ink/70">or</p>
          <a
            href="/api/auth/google"
            className="inline-flex min-h-[52px] items-center justify-center rounded-control border border-ink bg-ivory px-5 font-semibold focus-ring hover:bg-mist"
          >
            Continue with Google
          </a>
        </>
      )}

      <p role="status" className="min-h-[1.5rem] text-sm">
        {message}
      </p>
      {mode === "signup" && (
        <p className="text-sm text-ink/70">
          Membership is approved by our team. Signing in with Google also sends a request if you are
          new.
        </p>
      )}
    </div>
  );
}
