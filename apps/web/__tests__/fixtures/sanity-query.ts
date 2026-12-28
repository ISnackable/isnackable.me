import { evaluate, parse } from "groq-js";

// Run the actual GROQ sent by the SDK, including POSTs for larger queries.
export async function evaluateSanityQuery(
  request: Request,
  dataset: Record<string, unknown>[]
) {
  const { searchParams } = new URL(request.url);
  const { query, params } =
    request.method === "POST"
      ? await request.json()
      : {
          query: searchParams.get("query"),
          params: Object.fromEntries(
            searchParams
              .entries()
              .filter(([key]) => key.startsWith("$"))
              .map(([key, value]) => [key.slice(1), JSON.parse(value)])
          ),
        };
  const result = await evaluate(parse(query, { params }), { dataset, params });
  return Response.json({
    result: await result.get(),
    syncTags: ["s1:fixture"],
  });
}
