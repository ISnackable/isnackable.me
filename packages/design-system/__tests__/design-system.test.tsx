import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test } from "vitest";
import { CodeSnippet } from "../components/code-snippet";
import { Toaster, toast } from "../components/ui/toast";
import { handleError } from "../utils/handle-error";

afterEach(() => {
  act(() => toast.close());
  cleanup();
});

test("application errors display a dismissible Base UI toast", async () => {
  const user = userEvent.setup();
  render(<Toaster timeout={0} />);

  act(() => handleError(new Error("Unable to save changes")));

  expect(await screen.findByText("Unable to save changes")).toBeDefined();
  act(() => screen.getByLabelText("Close toast").focus());
  await user.click(screen.getByRole("button", { name: "Close toast" }));
  await waitFor(() => {
    expect(screen.queryByText("Unable to save changes")).toBeNull();
  });
});

test("code snippets highlight code and copy the original whitespace", async () => {
  const code = 'const greeting = "Hello";\n\nconsole.log(greeting);\n';
  const user = userEvent.setup();

  const { container } = render(
    <CodeSnippet code={code} language="ts" title="greeting.ts" />
  );

  expect(screen.getByText("greeting.ts")).toBeDefined();
  const content = screen.getByLabelText("greeting.ts");
  expect(content.getAttribute("dir")).toBe("ltr");
  expect(content.getAttribute("tabindex")).toBe("0");
  expect(
    container.querySelectorAll('[data-slot="code-block-line"]')
  ).toHaveLength(3);
  await waitFor(() => {
    expect(content.querySelector('[style*="--shiki-light"]')).not.toBeNull();
  });

  await user.click(screen.getByRole("button", { name: "Copy" }));
  await screen.findByRole("button", { name: "Copied" });
  expect(await navigator.clipboard.readText()).toBe(code);
});

test("unknown code languages remain readable as plain text", () => {
  render(<CodeSnippet code="some output" language="unsupported-language" />);
  expect(screen.getByText("some output")).toBeDefined();
  expect(screen.getByRole("button", { name: "Copy" })).toBeDefined();
});
