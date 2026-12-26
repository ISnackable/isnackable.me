import { createSchema, type Source } from "sanity";
import {
  createStructureBuilder,
  type DocumentList,
  type List,
} from "sanity/structure";
import { schemaTypes } from "../schemas";
import { pageSingletons, structure } from "../studio/structure";

/** Exercise Sanity’s structure serializer without an authenticated Studio session. */
export function createStudioStructure() {
  const source = {
    name: "test",
    projectId: "example",
    dataset: "test",
    schema: createSchema({
      name: "test",
      types: schemaTypes
        .filter((type) => type.type === "document")
        .map(({ name, title }) => ({
          name,
          title,
          type: "document",
          fields: [{ name: "title", type: "string" }],
        })),
    }),
    document: {
      singletons: [
        ...pageSingletons,
        { id: "settings", schemaType: "settings", documentId: "settings" },
      ],
      resolveNewDocumentOptions: () => [],
    },
    templates: pageSingletons.map(({ id, schemaType, initialValue }) => ({
      id,
      singleton: id,
      schemaType,
      value: initialValue,
    })),
    i18n: { t: (key: string) => key },
  } as unknown as Source;
  const builder = createStructureBuilder({
    source,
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
