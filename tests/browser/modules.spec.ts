import { expect, test } from "@playwright/test";
import {
  codeFixture,
  localizedSlug,
  localizedTitles,
} from "../../apps/web/__tests__/fixtures/cms-modules";

for (const [language, title] of Object.entries(localizedTitles)) {
  test(`${language} slugs with reserved characters resolve to the same article and social card`, async ({
    page,
    baseURL,
  }) => {
    const path = `/${language}/blog/${encodeURIComponent(localizedSlug)}`;
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("main h1")).toHaveText(title);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      new RegExp(title)
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new URL(path, baseURL).href
    );
    const image = `${path}/opengraph-image`;
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      new URL(image, baseURL).href
    );
    const card = await page.request.get(image);
    expect(card.status()).toBe(200);
    expect(card.headers()["content-type"]).toBe("image/png");
    const png = await card.body();
    expect(png.readUInt32BE(16)).toEqual(1200);
    expect(png.readUInt32BE(20)).toEqual(630);
  });
}

test("highlighting survives mixed languages across Worker requests", async ({
  page,
}) => {
  const article = "/en/blog/test-module-fixture";
  const keyword = page
    .locator('[data-language="typescript"] code')
    .getByText("const", { exact: true });
  await page.goto(article);
  await expect(keyword).toHaveCSS("color", "rgb(207, 34, 46)");
  await page.goto("/en/blog/test-languages");
  for (const [language, text] of [
    ["mysql", "SELECT"],
    ["php", "echo"],
    ["groq", "=="],
    ["tsx", "const"],
  ]) {
    const code = page.locator(`[data-language="${language}"] code`);
    await expect(code.getByText(text, { exact: true })).toHaveCSS(
      "color",
      "rgb(207, 34, 46)"
    );
  }
  await expect(page.locator('[data-language="unknown"] code')).toHaveText(
    "<script>alert(1)</script>"
  );
  await expect(page.locator("code script")).toHaveCount(0);
  await page.goto(article);
  await expect(keyword).toHaveCSS("color", "rgb(207, 34, 46)");
});

test("shared modules use theme defaults, stable anchors, and keyboard accordions", async ({
  page,
  isMobile,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/en/blog/test-module-fixture");
  await expect(page.locator("astro-island")).toHaveCount(0);
  const module = page.locator("#reader-note");
  await expect(module).toHaveCSS("scroll-margin-top", "96px");
  await expect(module.locator('[data-slot="alert"]')).not.toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)"
  );
  const gallery = page.locator("[data-gallery]");
  await expect(gallery).toHaveCSS("display", "grid");
  expect(
    await gallery.evaluate(
      (element) =>
        getComputedStyle(element).gridTemplateColumns.split(" ").length
    )
  ).toBe(isMobile ? 1 : 3);
  await expect(page.locator("[data-article-body] [data-module]")).toHaveCount(
    4
  );
  const code = page.locator('[data-slot="code-block-content"]');
  await expect(code).toContainText('const greeting = "<script>";');
  await expect(code.locator("script")).toHaveCount(0);

  const greeting = code.getByText('"<script>"', { exact: true });
  await expect(greeting).toHaveCSS("color", "rgb(10, 48, 105)");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (text: string) => {
          document.documentElement.dataset.copiedCode = text;
          return Promise.resolve();
        },
      },
    });
  });
  await page.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-copied-code",
    codeFixture.code
  );
  await expect(
    page.getByRole("button", { name: "Copied", exact: true })
  ).toBeVisible();
  const trigger = page.locator("summary", { hasText: "How does it work?" });
  await expect(trigger).toHaveAttribute("data-index", "0");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger.locator("..")).toHaveAttribute("open", "");
  await expect(
    page.getByText("The complete explanation.", { exact: true })
  ).toBeVisible();
  await expect
    .poll(() =>
      page.locator('[data-slot="accordion-content"]').evaluate((panel) => {
        const text = panel.querySelector("p")?.getBoundingClientRect();
        const bounds = panel.getBoundingClientRect();
        return Boolean(
          text && bounds.height > 0 && bounds.bottom >= text.bottom - 1
        );
      })
    )
    .toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("modules-light.png"),
    fullPage: true,
  });
  await page.keyboard.press("Enter");
  await expect(trigger.locator("..")).not.toHaveAttribute("open", "");
  await expect(
    page.getByText("The complete explanation.", { exact: true })
  ).toBeHidden();

  const lightBackground = await module
    .locator('[data-slot="alert"]')
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(greeting).toHaveCSS("color", "rgb(165, 214, 255)");
  await expect(module.locator('[data-slot="alert"]')).not.toHaveCSS(
    "background-color",
    lightBackground
  );
  await expect(trigger).toHaveCSS(
    "color",
    await page
      .locator("[data-article-body]")
      .evaluate((element) => getComputedStyle(element).color)
  );
  await page.screenshot({
    path: testInfo.outputPath("modules-dark.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await gallery.evaluate(
      (element) =>
        getComputedStyle(element).gridTemplateColumns.split(" ").length
    )
  ).toBe(1);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
