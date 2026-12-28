import type { ClientConfig } from "@sanity/client";
import type { FunctionContext } from "@sanity/functions";
import { evaluate, parse } from "groq-js";
import { expect, test } from "vitest";
import { handler } from "../index";
import { mergeLabels, uniqueLabels } from "../labels";

const article = {
  _id: "article",
  _rev: "revision-1",
  _type: "post",
  tags: ["Security", "security", "docker"],
};

const project = { _id: "article", _rev: "revision-1", _type: "project" };

interface Generation {
  instructionParams: {
    summary: unknown;
    vocabulary: { query: string; params: Record<string, string> };
  };
  target: unknown;
}

interface Fixture {
  document?: Record<string, unknown> | null;
  generated?: Record<string, unknown>;
  mutationStatus?: number;
}

function fixture({
  document = article,
  generated = {
    tags: [" security ", "Docker", "DOCKER", "AWS", " ", null, 42],
  },
  mutationStatus = 200,
}: Fixture = {}) {
  const reads: string[] = [];
  const generations: Generation[] = [];
  const mutations: unknown[] = [];

  // Exercise the SDK's real request builder and error handling at the HTTP boundary.
  const resolveFetch: NonNullable<ClientConfig["resolveFetch"]> =
    () => async (input, init) => {
      const request = new Request(input, init);
      const { pathname, searchParams } = new URL(request.url);
      switch (`${request.method} ${pathname}`) {
        case "GET /vX/data/doc/test/article":
          reads.push(pathname);
          return Response.json({ documents: document ? [document] : [] });
        case "POST /vX/agent/action/generate/test":
          generations.push(await request.json());
          return Response.json(generated);
        case "POST /vX/data/mutate/test":
          mutations.push({
            body: await request.json(),
            returnDocuments: searchParams.get("returnDocuments") === "true",
          });
          return Response.json(
            mutationStatus === 200
              ? { results: [{ id: article._id }] }
              : { error: "Service unavailable" },
            { status: mutationStatus }
          );
        default:
          throw new Error(`Unexpected Sanity request ${pathname}`);
      }
    };

  const clientOptions = {
    apiHost: "https://api.example.invalid",
    projectId: "portfolio",
    dataset: "test",
    token: "",
    resolveFetch,
  };

  async function run({ local = false, id = article._id } = {}) {
    const context: Pick<FunctionContext, "clientOptions" | "local"> = {
      local,
      clientOptions,
    };
    await handler({
      context: context as FunctionContext,
      event: { data: { _id: id, _rev: article._rev } },
    });
  }
  return { generations, mutations, reads, run };
}

function expectedPatch(set: Record<string, string[]>) {
  return {
    body: {
      mutations: [
        { patch: { id: article._id, ifRevisionID: article._rev, set } },
      ],
    },
    returnDocuments: false,
  };
}

test("deduplicates existing and generated tags before any write, retaining curated spelling", async () => {
  const api = fixture();
  await api.run();
  expect(api.reads).toHaveLength(1);
  expect(api.generations).toMatchObject([
    {
      noWrite: true,
      target: { path: "tags", operation: "set" },
      instructionParams: { currentLabels: { value: '["Security","docker"]' } },
    },
  ]);
  expect(api.mutations).toEqual([
    expectedPatch({ tags: ["Security", "docker", "aws"] }),
  ]);
});

test("repeated suggestions leave an already unique tag list unchanged", async () => {
  const api = fixture({
    document: { ...article, tags: ["Security", "docker", "aws"] },
  });
  await api.run();
  expect(api.mutations).toEqual([]);
});

test("local previews never patch the Content Lake", async () => {
  const api = fixture();
  await api.run({ local: true });
  expect(api.generations).toMatchObject([{ noWrite: true }]);
  expect(api.mutations).toEqual([]);
});

test("projects write Technologies, retain proper casing and use only project technology vocabulary", async () => {
  const api = fixture({
    document: {
      ...project,
      technologies: ["TypeScript", "typescript", "React"],
    },
    generated: {
      technologies: [" react ", "Next.js", "TypeScript", "next.JS", " "],
    },
  });
  await api.run();
  const [request] = api.generations;
  expect(request.target).toEqual({ path: "technologies", operation: "set" });
  expect(request.instructionParams.summary).toEqual({
    type: "field",
    path: "summary",
  });
  const vocabulary = request.instructionParams.vocabulary;
  const dataset = [
    { _id: "post", _type: "post", tags: ["security"] },
    {
      _id: "project",
      _type: "project",
      technologies: ["React", "TypeScript"],
      tags: ["obsolete-topic"],
    },
    { _id: "drafts.private", _type: "project", technologies: ["private"] },
    {
      _id: "versions.release.private",
      _type: "project",
      technologies: ["future"],
    },
    { _id: "article", _type: "project", technologies: ["self"] },
  ];
  const tags = await (
    await evaluate(parse(vocabulary.query), {
      dataset,
      params: vocabulary.params,
    })
  ).get();
  expect(tags.sort()).toEqual(["React", "TypeScript"]);
  expect(api.mutations).toEqual([
    expectedPatch({ technologies: ["TypeScript", "React", "Next.js"] }),
  ]);
});

test("blog vocabulary does not mix technology labels or retired project tags into topics", async () => {
  const api = fixture();
  await api.run();
  const vocabulary = api.generations[0].instructionParams.vocabulary;
  const dataset = [
    { _id: "other-post", _type: "post", tags: ["security"] },
    {
      _id: "project",
      _type: "project",
      tags: ["obsolete-topic"],
      technologies: ["React"],
    },
  ];
  const tags = await (
    await evaluate(parse(vocabulary.query), {
      dataset,
      params: vocabulary.params,
    })
  ).get();
  expect(tags).toEqual(["security"]);
});

test("repeated project suggestions do not change curated spelling or create a Tags field", async () => {
  const api = fixture({
    document: { ...project, technologies: ["TypeScript"] },
    generated: { technologies: ["typescript", "TYPESCRIPT"] },
  });
  await api.run();
  expect(api.mutations).toEqual([]);
});

test.each([undefined, ["TypeScript"]])(
  "an empty technology result never invents labels or removes curated values",
  async (technologies) => {
    const api = fixture({
      document: { ...project, technologies },
      generated: { technologies: [] },
    });
    await api.run();
    expect(api.mutations).toEqual([]);
  }
);

test("ignores event deliveries superseded by another edit or a prior tagging run", async () => {
  const api = fixture({ document: { ...article, _rev: "revision-2" } });
  await api.run();
  expect(api.generations).toEqual([]);
  expect(api.mutations).toEqual([]);
});

test.each(["drafts.article", "versions.release.article"])(
  "does not tag or publish %s",
  async (id) => {
    const api = fixture();
    await api.run({ id });
    expect(api.reads).toEqual([]);
    expect(api.generations).toEqual([]);
  }
);

test.each([null, { ...article, _type: "settings" }])(
  "skips deleted or unsupported documents",
  async (document) => {
    const api = fixture({ document });
    await api.run();
    expect(api.generations).toEqual([]);
  }
);

test("does not retry a revision conflict over a newer editor change", async () => {
  const api = fixture({ mutationStatus: 409 });
  await expect(api.run()).resolves.toBeUndefined();
  expect(api.mutations).toHaveLength(1);
});

test("surfaces service failures instead of reporting success", async () => {
  const api = fixture({ mutationStatus: 503 });
  await expect(api.run()).rejects.toMatchObject({ statusCode: 503 });
});

test.each([undefined, [null, 5, " "]])(
  "rejects unusable AI output without changing stored tags",
  async (tags) => {
    const api = fixture({ generated: { tags } });
    await expect(api.run()).rejects.toThrow("no valid tags");
    expect(api.mutations).toEqual([]);
  }
);

test("limits new suggestions without discarding curated tags", async () => {
  const api = fixture({
    document: { ...article, tags: ["Curated"] },
    generated: { tags: ["aws", "aws", "docker", "security", "extra"] },
  });
  await api.run();
  expect(api.mutations).toEqual([
    expectedPatch({ tags: ["Curated", "aws", "docker", "security"] }),
  ]);
});

test("label normalization drops non-string and blank values before applying the suggestion cap", () => {
  const existing = uniqueLabels(["  MySQL ", "mysql", null, " "]);
  const generated = [
    " SQLite ",
    "",
    42,
    "sqlite",
    "PostgreSQL",
    "DuckDB",
    "more",
  ];
  expect(mergeLabels(existing, generated, "technologies")).toEqual([
    "MySQL",
    "SQLite",
    "PostgreSQL",
    "DuckDB",
  ]);
  expect(mergeLabels(existing, generated, "tags")).toEqual([
    "MySQL",
    "sqlite",
    "postgresql",
    "duckdb",
  ]);
  expect(existing).toEqual(["MySQL"]);
});
