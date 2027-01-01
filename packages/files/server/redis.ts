import { Redis } from "@upstash/redis/cloudflare";
import { z } from "zod";

import { FilesError } from "../contracts/errors";

const redisConfig = z.object({
  url: z.url({ protocol: /^https$/ }),
  token: z.string().min(1),
});

let client: Redis | undefined;

/** The setup CLI can explain missing credentials before making a request. */
export function getRedis() {
  if (client) {
    return client;
  }

  const { data } = redisConfig.safeParse({
    url: process.env.KV_REST_API_URL,
    token: process.env.KV_REST_API_TOKEN,
  });

  if (!data) {
    return;
  }

  client = new Redis({
    ...data,
    enableAutoPipelining: false,
    // A single Graph request can also need a token refresh. Bound total subrequests.
    retry: { retries: 1 },
    signal: () => AbortSignal.timeout(8000),
  });

  return client;
}

export function requireFilesRedis() {
  const redis = getRedis();

  if (!redis) {
    throw new FilesError("unconfigured");
  }

  return redis;
}
