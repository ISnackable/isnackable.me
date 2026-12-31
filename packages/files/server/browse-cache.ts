import type { BrowsePage } from "../contracts/responses";
import { requireFilesRedis } from "./redis";

const browseFreshSeconds = 15;
const browseStaleSeconds = 15;
const browseLifetimeSeconds = browseFreshSeconds + browseStaleSeconds;

export type WaitUntil = (work: Promise<void>) => void;

interface BrowseSnapshot {
  readonly freshUntil: number;
  readonly page: BrowsePage;
}

// A refresh may finish after a cold request has populated a newer snapshot.
const replaceBrowseSnapshot = `
local current = redis.call("GET", KEYS[1])
if current and cjson.decode(current).freshUntil ~= tonumber(ARGV[1]) then return 0 end
redis.call("SET", KEYS[1], ARGV[2], "EX", ARGV[3])
return 1
`;

function snapshot(page: BrowsePage): BrowseSnapshot {
  return { freshUntil: Date.now() + browseFreshSeconds * 1000, page };
}

async function refreshSnapshot(
  redis: ReturnType<typeof requireFilesRedis>,
  key: string,
  freshUntil: number,
  load: () => Promise<BrowsePage>,
) {
  // Claim one refresh per stale snapshot across server instances.
  const claim = await redis.set(`${key}:refresh:${freshUntil}`, "1", {
    ex: browseLifetimeSeconds,
    nx: true,
  });

  if (!claim) {
    return;
  }

  const refreshed = snapshot(await load());

  await redis.eval<[number, string, number], number>(
    replaceBrowseSnapshot,
    [key],
    [freshUntil, JSON.stringify(refreshed), browseLifetimeSeconds],
  );
}

interface FirstPageRequest {
  readonly key: string;
  readonly load: (signal: AbortSignal) => Promise<BrowsePage>;
  readonly signal: AbortSignal;
  readonly waitUntil: WaitUntil;
}

/** Serve a stale first page briefly while one Worker refreshes it in the background. */
export async function readCachedFirstPage({ key, load, signal, waitUntil }: FirstPageRequest) {
  const redis = requireFilesRedis();
  const cached = await redis.get<BrowseSnapshot>(key).catch(() => null);
  const now = Date.now();

  if (cached && now < cached.freshUntil + browseStaleSeconds * 1000) {
    if (now >= cached.freshUntil) {
      waitUntil(
        refreshSnapshot(redis, key, cached.freshUntil, () =>
          load(AbortSignal.timeout(10_000)),
        ).catch(() => {
          console.warn({
            operation: "files.browse.refresh",
            outcome: "failed",
            durationMs: Date.now() - now,
          });
        }),
      );
    }

    return cached.page;
  }

  const page = await load(signal);

  await redis
    .set(key, snapshot(page), { ex: browseLifetimeSeconds, nx: true })
    .catch(() => undefined);

  return page;
}
