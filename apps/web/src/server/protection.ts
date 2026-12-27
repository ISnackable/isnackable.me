import type { RequestPolicy } from "./request-policy";

/** Files APIs fail closed when Arcjet is unavailable. Public pages remain readable. */
export async function protectRequest(
  { bots, kind }: RequestPolicy,
  request: Request
) {
  if (!process.env.ARCJET_KEY) {
    return;
  }

  try {
    const { default: arcjetClient, detectBot } = await import("arcjet:client");
    const client =
      bots === null
        ? arcjetClient
        : arcjetClient.withRule(detectBot({ mode: "LIVE", allow: bots }));
    const decision = await client.protect(request, {
      ipSrc: request.headers.get("CF-Connecting-IP") ?? undefined,
      userAgent: request.headers.get("user-agent")?.trim() || "(missing)",
    });

    if (decision.isErrored()) {
      return protectionUnavailable(kind);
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
    return protectionUnavailable(kind);
  }
}

function protectionUnavailable(kind: RequestPolicy["kind"]) {
  console.warn("Arcjet request protection unavailable");
  if (kind === "files-api") {
    return Response.json(
      { error: "unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
