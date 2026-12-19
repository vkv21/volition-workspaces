import { useEffect, useRef } from "react";

interface TurnstileApi {
  render: (el: HTMLElement, opts: { sitekey: string }) => string;
  remove: (id: string) => void;
}

// Cloudflare's published always-pass test key, used only by `npm run dev`.
const DEV_SITE_KEY = "1x00000000000000000000AA";
const siteKey = import.meta.env.DEV ? DEV_SITE_KEY : import.meta.env.VITE_TURNSTILE_SITE_KEY;

let loading: Promise<TurnstileApi> | undefined;
function load(): Promise<TurnstileApi> {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve((window as unknown as { turnstile: TurnstileApi }).turnstile);
    s.onerror = () => {
      loading = undefined;
      reject(new Error("turnstile failed to load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Renders the Turnstile challenge. The widget adds a hidden `cf-turnstile-response`
 * input to the surrounding form, so ApiForm sends it with the other fields.
 */
export function Turnstile() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!siteKey || !ref.current) return;
    let id: string | undefined;
    let api: TurnstileApi | undefined;
    let gone = false;
    load()
      .then((t) => {
        if (gone || !ref.current) return;
        api = t;
        id = t.render(ref.current, { sitekey: siteKey });
      })
      .catch(() => {});
    return () => {
      gone = true;
      if (api && id) api.remove(id);
    };
  }, []);

  return <div ref={ref} />;
}
