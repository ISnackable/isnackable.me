// @vitest-environment node
import FilesBrowser from "@files/components/files/browser";
import { getFilesDictionary } from "@repo/internationalization/dictionaries";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";

test("the server shell renders decoded file names with links that preserve encoding", async () => {
  const dictionary = await getFilesDictionary("en");
  const html = renderToString(
    <FilesBrowser
      dictionary={dictionary}
      locale="en"
      pathname="/en/files/First%20folder/50%25%20ready%20%231.txt"
    />
  );
  expect(html).toContain("50% ready #1.txt");
  expect(html).toContain('href="/en/files/First%20folder"');
  expect(html).toContain('data-slot="files-loading-panel"');
});
