import { ClientSecretPost, type TokenEndpointResponse } from "oauth4webapi";
import type { FilesSettings } from "../settings";

export const graphOrigin = "https://graph.microsoft.com";
export const filesReadScope = `${graphOrigin}/Files.Read`;
const consumerTenant = "9188040d-6c67-4c5b-b112-36a304b66dad";

export function createMicrosoftClient({
  clientId,
  clientSecret,
  tenantId,
}: Pick<FilesSettings, "clientId" | "clientSecret" | "tenantId">) {
  const authority = `https://login.microsoftonline.com/${tenantId ?? consumerTenant}`;
  return {
    server: {
      issuer: `${authority}/v2.0`,
      authorization_endpoint: `${authority}/oauth2/v2.0/authorize`,
      token_endpoint: `${authority}/oauth2/v2.0/token`,
    },
    client: { client_id: clientId },
    authenticate: ClientSecretPost(clientSecret),
  };
}

export function tokenCredentials(
  result: TokenEndpointResponse,
  previousRefreshToken?: string
) {
  const refreshToken = result.refresh_token ?? previousRefreshToken;
  if (!(refreshToken && result.expires_in)) {
    throw new Error("Incomplete OneDrive authorization");
  }
  return {
    accessToken: result.access_token,
    expiresAt: Date.now() + result.expires_in * 1000,
    refreshToken,
  };
}
