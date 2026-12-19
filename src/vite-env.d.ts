/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Cloudflare Turnstile site key (public). Required for production builds. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
