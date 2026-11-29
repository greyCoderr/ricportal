import type { AppConfig } from "../../config/app-config.js";

// The Content-Security-Policy directives on top of Helmet's defaults.
// DEC-022: fonts only from this origin; styles from this origin plus inline
// styles, which React and FullCalendar need.
// J4(b), DEC-063: Helmet adds upgrade-insecure-requests by default. Off
// outside production, because the laptop and a phone in the same network use
// plain http, and the directive would send every request for a script or an
// image to https, which nothing answers. null removes a Helmet default.
export function cspDirectives(nodeEnv: AppConfig["NODE_ENV"]) {
  return {
    "font-src": ["'self'"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "upgrade-insecure-requests": nodeEnv === "production" ? [] : null,
  };
}
