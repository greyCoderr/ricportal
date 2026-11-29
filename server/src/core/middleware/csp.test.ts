import { describe, expect, it } from "vitest";
import { cspDirectives } from "./csp.js";

// J4(b): upgrade-insecure-requests only in production. On the laptop and on a
// phone in the same network the app runs on plain http, where the directive
// would send every script and image request to https, which does not answer.
describe("cspDirectives", () => {
  it("production keeps Helmet's upgrade-insecure-requests", () => {
    expect(cspDirectives("production")["upgrade-insecure-requests"]).toEqual(
      [],
    );
  });

  it.each(["development", "test"] as const)("%s turns it off", (nodeEnv) => {
    expect(cspDirectives(nodeEnv)["upgrade-insecure-requests"]).toBe(null);
  });

  it.each(["development", "test", "production"] as const)(
    "%s keeps the DEC-022 font and style rules",
    (nodeEnv) => {
      const directives = cspDirectives(nodeEnv);
      expect(directives["font-src"]).toEqual(["'self'"]);
      expect(directives["style-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    },
  );
});
