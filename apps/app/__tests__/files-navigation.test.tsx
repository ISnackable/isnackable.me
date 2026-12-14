import FilesBrowser from "@files/components/files/browser";
import { getFilesDictionary } from "@repo/internationalization/dictionaries";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  history.replaceState(null, "", "/");
});

test("following a breadcrumb opens the encoded folder at the top", async () => {
  const dictionary = await getFilesDictionary("en");
  const pathname = "/en/files/Folder%252F/100%25.txt";
  history.replaceState(null, "", pathname);
  const scroll = vi.spyOn(window, "scrollTo").mockReturnValue(undefined);
  render(
    <SWRConfig value={{ isPaused: () => true }}>
      <FilesBrowser dictionary={dictionary} locale="en" pathname={pathname} />
    </SWRConfig>
  );
  expect(scroll).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("link", { name: "Folder%2F" }));
  expect(location.pathname).toBe("/en/files/Folder%252F");
  expect(screen.getByRole("heading", { name: "Folder%2F" })).toBeTruthy();
  expect(scroll).toHaveBeenCalledExactlyOnceWith(0, 0);
});
