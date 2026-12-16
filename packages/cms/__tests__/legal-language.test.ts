import { evaluate, parse } from "groq-js";
import { expect, test } from "vitest";
import migration from "../migrations/set-legal-language";

test("the legal migration only fills missing language on source documents and drafts", async () => {
  const dataset = [
    { _type: "legalPage", _id: "source" },
    { _type: "legalPage", _id: "drafts.source" },
    { _type: "legalPage", _id: "versions.release.source" },
    { _type: "legalPage", _id: "translation", language: "ja" },
    { _type: "post", _id: "post" },
  ];
  const params = { types: migration.documentTypes };
  const query = parse(`*[_type in $types && (${migration.filter})]._id`, {
    params,
  });
  const result = await evaluate(query, { dataset, params });
  expect(await result.get()).toEqual(["source", "drafts.source"]);
  expect(migration.migrate.document()).toEqual({
    path: ["language"],
    op: { type: "setIfMissing", value: "en" },
  });
});
