// Sanity 7 exposes its workspace and structure builders only through these test-only imports.
import { createClient } from "@sanity/client";
import {
  createMockAuthStore,
  createWorkspaceFromConfig,
} from "sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy";
import { createStructureBuilder } from "sanity/_dangerously_use_private_internals_that_do_not_follow_semver/structure";
import type { DocumentList, List } from "sanity/structure";
import { schemaTypes } from "../schemas";
import { pageSingletons, structure } from "../studio/structure";

/** Exercise Sanity’s structure serializer without an authenticated Studio session. */
export async function createStudioStructure() {
  const workspace = await createWorkspaceFromConfig({
    name: "test",
    auth: createMockAuthStore({
      client: createClient({
        projectId: "example",
        dataset: "test",
        apiVersion: "2026-01-01",
        useCdn: false,
      }),
      currentUser: null,
    }),
    projectId: "example",
    dataset: "test",
    schema: {
      types: schemaTypes
        .filter((type) => type.type === "document")
        .map(({ name, title }) => ({
          name,
          title,
          type: "document",
          fields: [{ name: "title", type: "string" }],
        })),
    },
    document: { singletons: ["settings", ...pageSingletons] },
  });
  const builder = createStructureBuilder({
    workspace,
    perspectiveStack: ["published"],
  });
  return structure(builder).serialize();
}

export function childList(item: List["items"][number] | undefined): List {
  const child = item?.type === "listItem" ? item.child : null;
  if (
    !child ||
    typeof child !== "object" ||
    !("type" in child) ||
    child.type !== "list"
  ) {
    throw new Error(`Expected a child list for ${item?.id}`);
  }
  return child as List;
}

export function childDocumentList(
  item: List["items"][number] | undefined
): DocumentList {
  const child = item?.type === "listItem" ? item.child : null;
  if (
    !child ||
    typeof child !== "object" ||
    !("type" in child) ||
    child.type !== "documentList"
  ) {
    throw new Error(`Expected a document list for ${item?.id}`);
  }
  return child as DocumentList;
}
