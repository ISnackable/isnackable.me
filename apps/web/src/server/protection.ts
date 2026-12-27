import type { BotAllowlist } from "@repo/security/bots";

/** Files APIs fail closed when Arcjet is unavailable. Public pages remain readable. */
export async function protectRequest(
  allow: BotAllowlist | null,
  request: Request
) {
  if (!process.env.ARCJET_KEY) {
    return;
  }

  try {
    const { default: arcjetClient, detectBot } = await import("arcjet:client");
    const client =
      allow === null
        ? arcjetClient
        : arcjetClient.withRule(detectBot({ mode: "LIVE", allow }));
    const decision = await client.protect(request, {
      ipSrc: request.headers.get("CF-Connecting-IP") ?? undefined,
      userAgent: request.headers.get("user-agent")?.trim() || "(missing)",
    });

    if (decision.isErrored()) {
      return protectionUnavailable(request);
    }
    if (decision.isDenied()) {
      const reason = decision.reason;
      const rateLimited = reason.isRateLimit();
      const headers = new Headers({ "Cache-Control": "private, no-store" });
      if (rateLimited) {
        const { reset, resetTime } = reason;
        const seconds = resetTime
          ? (resetTime.getTime() - Date.now()) / 1000
          : reset;
        headers.set("Retry-After", String(Math.max(1, Math.ceil(seconds))));
      }
      return Response.json(
        { error: rateLimited ? "rate-limited" : "denied" },
        {
          headers,
          status: rateLimited ? 429 : 403,
        }
      );
    }
  } catch {
    return protectionUnavailable(request);
  }
}

function protectionUnavailable(request: Request) {
  console.warn("Arcjet request protection unavailable");
  if (new URL(request.url).pathname.startsWith("/api/files/")) {
    return Response.json(
      { error: "unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
