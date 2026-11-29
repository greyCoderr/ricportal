import compression from "compression";
import cookieParser from "cookie-parser";
import express, { type Express } from "express";
import helmet from "helmet";
import type { AppConfig } from "../../config/app-config.js";
import { cspDirectives } from "./csp.js";
import { createGlobalRateLimit } from "./rate-limit.js";

// Order (DEC-015): trust proxy, helmet, compression, rate limit, JSON body,
// cookies. The request id runs before this, and routes, 404 and the error
// handler after it.
export function applyRequestPipeline(app: Express, config: AppConfig): void {
  app.set("trust proxy", config.TRUST_PROXY);
  app.use(
    helmet({
      // Helmet defaults with the changes in csp.ts (DEC-022, DEC-063).
      contentSecurityPolicy: { directives: cspDirectives(config.NODE_ENV) },
    }),
  );
  app.use(compression());
  if (config.RATE_LIMIT_ENABLED) {
    // The API only (AUD-016): the scripts and images of the built client
    // must not use up a user's requests.
    app.use("/api", createGlobalRateLimit(config));
  }
  app.use(express.json({ limit: config.BODY_LIMIT }));
  app.use(cookieParser());
}
