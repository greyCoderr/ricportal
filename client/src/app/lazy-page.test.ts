import { describe, expect, it, vi } from "vitest";
import type { ComponentType } from "react";
import { lazyPage } from "./lazy-page";

const Hello: ComponentType = () => null;
const Other: ComponentType = () => null;

describe("lazyPage (J4e code splitting)", () => {
  it("does not load the page module until the route is visited", () => {
    const load = vi.fn(() => Promise.resolve({ Hello, Other }));

    lazyPage(load, "Hello");

    expect(load).not.toHaveBeenCalled();
  });

  it("resolves to the named export as the route Component", async () => {
    const route = lazyPage(() => Promise.resolve({ Hello, Other }), "Other");

    await expect(route.lazy()).resolves.toEqual({ Component: Other });
  });
});
