import { describe, expect, it } from "vitest";
import type { DataRouteObject } from "react-router";
import { router } from "./router";

function allRoutes(routes: DataRouteObject[]): DataRouteObject[] {
  return routes.flatMap((route) => [route, ...allRoutes(route.children ?? [])]);
}

describe("router code splitting (J4e)", () => {
  it("every lazy page route loads a component when visited", async () => {
    const lazyRoutes = allRoutes(router.routes).filter(
      (route) => route.lazy !== undefined,
    );

    // Calendar, Students, Reports and the rest of the pages are all lazy.
    expect(lazyRoutes.length).toBeGreaterThanOrEqual(20);

    for (const route of lazyRoutes) {
      const load = route.lazy as () => Promise<{ Component?: unknown }>;
      const loaded = await load();
      expect(loaded.Component, `route ${route.path ?? "(layout)"}`).toEqual(
        expect.any(Function),
      );
    }
  });

  it("keeps the login page in the entry script (first screen)", () => {
    const login = allRoutes(router.routes).find(
      (route) => route.path === "/login",
    );

    expect(login?.element).toBeDefined();
    expect(login?.lazy).toBeUndefined();
  });
});
