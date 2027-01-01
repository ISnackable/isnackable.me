import { expect, test } from "@playwright/test";

import { webOrigin } from "../fixtures/browser-servers.mjs";
import { createWorker } from "../fixtures/local-worker.mjs";

const requests: URL[] = [];
let worker: Awaited<ReturnType<typeof createWorker>>;

test.beforeAll(async () => {
  worker = await createWorker({
    outbound(request: Request) {
      requests.push(new URL(request.url));

      return Response.json({ result: null, syncTags: ["s1:missing"] });
    },
  });
  await worker.ready;
});

test.afterAll(async () => {
  await worker.dispose();
});

for (const [path, reads] of [
  ["/404", 0],
  ["/missing-page", 0],
  ["/example.php", 0],
  ["/ja/missing/extra", 0],
  ["/en/blog/missing", 1],
  ["/ja/projects/missing", 1],
  ["/zh/legal/missing", 1],
] as const) {
  test(`the Worker makes ${reads} CMS requests for ${path}`, async () => {
    requests.length = 0;
    const response = await worker.dispatchFetch(webOrigin + path);

    expect(response.status).toBe(404);
    expect(await response.text()).toContain('id="error-title"');
    expect(requests).toHaveLength(reads);

    for (const url of requests) {
      expect(url.hostname).toMatch(/\.apicdn\.sanity\.io$/);
      expect(url.searchParams.get("$slug")).toBe('"missing"');
    }
  });
}
