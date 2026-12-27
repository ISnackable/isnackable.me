import { createHmac } from "node:crypto";
import {
  processRefreshTokenResponse,
  ResponseBodyError,
  refreshTokenGrantRequest,
} from "oauth4webapi";
import { z } from "zod";
import { FilesError } from "../../contracts/errors";
import { isFilePath } from "../../contracts/paths";
import { openJson, sealJson } from "../crypto";
import { requireFilesRedis } from "../redis";
import {
  contentHostname,
  type FilesSettings,
  getSettings,
  oneDriveId,
} from "../settings";
import type { GraphDrive } from "./graph";
import {
  createMicrosoftClient,
  filesReadScope,
  tokenCredentials,
} from "./oauth";

const connectionSchema = z.object({
  accessToken: z.string().min(1),
  expiresAt: z.number().int(),
  connectionId: z.uuid(),
  contentHost: contentHostname,
  driveId: oneDriveId,
  rootId: oneDriveId,
  rootPath: z.array(z.string()).min(1).refine(isFilePath),
  refreshToken: z.string().min(1),
});

export type OneDriveConnection = z.infer<typeof connectionSchema>;

export interface PublishedDrive extends GraphDrive {
  readonly connectionId: string;
  readonly contentHosts: ReadonlySet<string>;
}

const replaceConnection = `
if redis.call("GET", KEYS[1]) ~= ARGV[1] then return 0 end
redis.call("SET", KEYS[1], ARGV[2])
return 1
`;

function connectionKeys(settings: FilesSettings) {
  const scope = JSON.stringify([
    settings.clientId,
    settings.baseDirectory,
    settings.tenantId,
  ]);
  const namespace = "onedrive:v3";
  const hash = (purpose: string) =>
    createHmac("sha256", settings.secret).update(
      `${namespace}:${purpose}:${scope}`
    );

  return {
    encryptionKey: hash("cache").digest(),
    redisKey: `files:${namespace}:${hash("redis").digest("hex")}`,
  };
}

function openConnection(sealed: string, key: Buffer) {
  try {
    return connectionSchema.parse(openJson(sealed, key));
  } catch {
    // biome-ignore lint/style/useErrorCause: A corrupt record may contain credentials.
    throw new FilesError("unconfigured");
  }
}

export async function saveDriveConnection(connection: OneDriveConnection) {
  const { encryptionKey, redisKey } = connectionKeys(getSettings());
  const record = connectionSchema.parse(connection);
  await requireFilesRedis().set(redisKey, sealJson(record, encryptionKey));
}

async function refreshCredentials(
  settings: FilesSettings,
  record: OneDriveConnection
) {
  const { server, client, authenticate } = createMicrosoftClient(settings);
  try {
    const response = await refreshTokenGrantRequest(
      server,
      client,
      authenticate,
      record.refreshToken,
      {
        additionalParameters: { scope: filesReadScope },
        signal: AbortSignal.timeout(10_000),
      }
    );
    const result = await processRefreshTokenResponse(server, client, response);
    return tokenCredentials(result, record.refreshToken);
  } catch (error) {
    if (error instanceof ResponseBodyError && error.error === "invalid_grant") {
      // biome-ignore lint/style/useErrorCause: Keep Microsoft identity details out of the setup error.
      throw new FilesError("unconfigured");
    }
    throw error;
  }
}

async function acquireConnection(
  settings: FilesSettings,
  expectedConnection?: string,
  rejectedToken?: string
) {
  const redis = requireFilesRedis();
  const { encryptionKey, redisKey } = connectionKeys(settings);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: A conflict requires a fresh read of the winning record.
    const sealed = await redis.get<string>(redisKey);
    if (!sealed) {
      throw new FilesError("unconfigured");
    }
    const record = openConnection(sealed, encryptionKey);
    if (expectedConnection && record.connectionId !== expectedConnection) {
      throw new FilesError("unavailable");
    }

    // Another request may already have rotated the rejected token.
    if (
      record.expiresAt > Date.now() + 60_000 &&
      record.accessToken !== rejectedToken
    ) {
      return record;
    }
    const tokens = await refreshCredentials(settings, record);
    const renewed = { ...record, ...tokens };
    const updated = sealJson(renewed, encryptionKey);
    const stored = await redis.eval<[string, string], number>(
      replaceConnection,
      [redisKey],
      [sealed, updated]
    );
    if (stored === 1) {
      return renewed;
    }
  }
  throw new FilesError("unavailable");
}

export async function openPublishedDrive(): Promise<PublishedDrive> {
  const settings = getSettings();
  const record = await acquireConnection(settings);
  const { connectionId, contentHost, driveId, rootId, rootPath } = record;
  let accessToken = record.accessToken;
  let refreshInFlight: Promise<string> | undefined;
  // Bound Redis and OAuth requests even if Graph repeatedly rejects new tokens.
  let remainingRefreshes = 2;
  return {
    accessToken: () => accessToken,
    connectionId,
    contentHosts: new Set([contentHost, ...settings.contentHosts]),
    driveId,
    refresh(rejectedToken) {
      if (accessToken !== rejectedToken) {
        return Promise.resolve(accessToken);
      }
      if (refreshInFlight) {
        return refreshInFlight;
      }
      if (remainingRefreshes === 0) {
        throw new FilesError("unavailable");
      }
      remainingRefreshes -= 1;
      refreshInFlight = acquireConnection(settings, connectionId, rejectedToken)
        .then(({ accessToken: renewedToken }) => {
          accessToken = renewedToken;
          return renewedToken;
        })
        .finally(() => {
          refreshInFlight = undefined;
        });
      return refreshInFlight;
    },
    rootId,
    rootPath,
  };
}
