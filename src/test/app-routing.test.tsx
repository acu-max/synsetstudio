import { createMemoryHistory, createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("matches the viewer at a GitHub Pages repository path", async () => {
    const history = createMemoryHistory({ initialEntries: ["/synsetstudio/"] });
    const router = createRouter({ routeTree, basepath: "/synsetstudio/", history });
    await router.load();

    expect(router.state.matches.at(-1)?.routeId).toBe("/");
  });
});
