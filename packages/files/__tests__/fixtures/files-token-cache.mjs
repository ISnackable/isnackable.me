export const clientId = "760779e6-ee5d-4149-9c24-d896ca371112";

export const accessToken = "fixture-personal-access-token";

export const refreshToken = "fixture-personal-refresh-token";

export function filesTokenCache(token = accessToken, lifetime = 3600) {
  return {
    accessToken: token,
    refreshToken,
    expiresAt: Date.now() + lifetime * 1000,
  };
}
