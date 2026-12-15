import { z } from "zod";

const contributionResponse = z.object({
  contributions: z.array(
    z.object({
      date: z.iso.date(),
      count: z.number().int().nonnegative(),
      level: z.number().int().min(0).max(4),
    })
  ),
});

async function fetchYear(username: string, year: number) {
  const url = new URL(
    `/v4/${encodeURIComponent(username)}`,
    "https://github-contributions-api.jogruber.de"
  );
  url.searchParams.set("y", String(year));

  // Cloudflare caches successful responses for a day. A failure can retry immediately.
  const options = {
    cf: {
      cacheEverything: true,
      cacheTtlByStatus: { "200": 86_400, "201-599": -1 },
    },
    signal: AbortSignal.timeout(8000),
  };
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`GitHub contributions request failed: ${response.status}`);
  }

  return contributionResponse.parse(await response.json()).contributions;
}

/** The heatmap covers 37 weeks, sometimes spanning New Year. */
export async function fetchContributions(
  username: string,
  first: Date,
  today: Date
) {
  const years = new Set([first.getUTCFullYear(), today.getUTCFullYear()]);
  const results = await Promise.all(
    Array.from(years, (year) => fetchYear(username, year))
  );
  return new Map(results.flat().map(({ date, count }) => [date, count]));
}
