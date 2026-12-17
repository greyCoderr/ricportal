import type { ComponentType } from "react";

// Loads one page only when its route is first visited, so the entry script
// holds the login screen and the shared shell, not every feature (J4e).
// Use it as a route property: { path, ...lazyPage(() => import("..."), "Name") }.
export function lazyPage<K extends string, M extends Record<K, ComponentType>>(
  load: () => Promise<M>,
  name: K,
): { lazy: () => Promise<{ Component: ComponentType }> } {
  return {
    lazy: async () => {
      const page = await load();
      return { Component: page[name] };
    },
  };
}
