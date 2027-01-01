import { vi } from "vitest";

import { createRedisFixture, redisHost, redisToken } from "./files-redis.mjs";
import { clientId } from "./files-token-cache.mjs";

type Reply = Response | ((request: Request) => Response | Promise<Response>);

export function filesNetwork(baseDirectory: string) {
  const redis = createRedisFixture();
  const requests: Request[] = [];
  const replies: Reply[] = [];

  vi.stubEnv("FILES_BASE_DIRECTORY", baseDirectory);
  vi.stubEnv("FILES_CLIENT_ID", clientId);
  vi.stubEnv("FILES_CLIENT_SECRET", "fixture-microsoft-client-secret");
  vi.stubEnv("FILES_CONTENT_HOSTS", "");
  vi.stubEnv("FILES_PROTECTED_FOLDERS", "{}");
  vi.stubEnv("FILES_SIGNING_SECRET", "fixture-only-signing-secret-000000");
  vi.stubEnv("FILES_TENANT_ID", "");
  vi.stubEnv("KV_REST_API_TOKEN", redisToken);
  vi.stubEnv("KV_REST_API_URL", `https://${redisHost}`);

  async function fetch(url: RequestInfo | URL, init?: RequestInit) {
    const request = new Request(url, init);

    if (new URL(request.url).hostname === redisHost) {
      return await redis.handle(request);
    }

    requests.push(request);
    const reply = replies.shift();

    if (!reply) {
      throw new Error("Unexpected OneDrive request");
    }

    return typeof reply === "function" ? reply(request) : reply;
  }

  return {
    fetch,
    requests,
    commands: redis.commands,
    enqueue(...responses: Reply[]) {
      replies.push(...responses);
    },
  };
}
