import { expect, test } from "@playwright/test";
import { webOrigin } from "../fixtures/browser-servers.mjs";

function studioResponse(path: string) {
  if (path.endsWith("/users/me")) {
    return {
      id: "test-user",
      displayName: "Test Editor",
      email: "editor@example.test",
      roles: [{ name: "editor", title: "Editor" }],
    };
  }
  if (path.endsWith("/grants")) {
    return {};
  }
  if (path.endsWith("/acl")) {
    return [{ filter: "true", permissions: ["read"] }];
  }
  if (path.includes("/data/query/")) {
    return { ms: 1, result: [] };
  }
  return [];
}

test("a signed-in editor can open the built Studio and navigate its content", async ({
  page,
}) => {
  // Mount the actual Studio and its plugins without a Sanity session or live data.
  await page.routeWebSocket("**/*", (socket) => socket.close());
  await page.route(
    (url) => url.origin !== webOrigin,
    (route) => {
      const { hostname, pathname } = new URL(route.request().url());
      if (
        hostname !== "api.sanity.io" &&
        !hostname.endsWith(".api.sanity.io")
      ) {
        return route.abort();
      }
      return route.fulfill({
        headers: {
          "access-control-allow-origin": webOrigin,
          "access-control-allow-credentials": "true",
        },
        json: studioResponse(pathname),
      });
    }
  );

  await page.goto("/studio");
  await expect(page.getByText("Media Tags", { exact: true })).toBeVisible();
  await expect(page.getByText("Media Folders", { exact: true })).toBeVisible();
  await page.getByText("Pages", { exact: true }).click();
  await expect(page).toHaveURL("/studio/structure/pages");
  await expect(page.getByText("Résumés", { exact: true })).toBeVisible();
  await page.getByText("Home", { exact: true }).click();
  await expect(page).toHaveURL("/studio/structure/pages;home");
});
