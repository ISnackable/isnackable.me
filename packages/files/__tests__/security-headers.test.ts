import { expect, test } from "vitest";
import { filesSecurityHeaders } from "../server/security-headers";

test("Files pages restrict uploads, embeds, and scripts", () => {
  const headers = filesSecurityHeaders("/en/files");
  const policy = headers.get("Content-Security-Policy");
  expect(policy).toContain("form-action 'self'");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain("worker-src 'self' blob:");
  expect(policy).not.toContain("'unsafe-eval'");
  expect(headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  expect(headers.get("Referrer-Policy")).toBe("no-referrer");
});

test("Files API responses cannot execute content", () => {
  expect(
    filesSecurityHeaders("/api/files/content").get("Content-Security-Policy")
  ).toBe("default-src 'none'; sandbox;");
});
