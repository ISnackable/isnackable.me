import { expect, test } from "@playwright/test";
import { openContentPage } from "./content-page";

test.use({ colorScheme: "dark", reducedMotion: "reduce" });

test("the desktop header prefetches reader pages without a hover", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "The mobile menu starts closed.");
  const [home, blog, projects] = await Promise.all([
    page.waitForRequest("/en"),
    page.waitForRequest("/en/blog"),
    page.waitForRequest("/en/projects"),
    openContentPage(page, "/en/blog/test-module-fixture"),
  ]);
  for (const request of [home, blog, projects]) {
    expect(request.isNavigationRequest()).toBe(false);
  }
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Files", exact: true })
  ).toHaveAttribute("data-astro-prefetch", "false");
});

test("the mobile header prefetches the brand first and menu destinations on open", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Only mobile has a collapsible menu.");
  await Promise.all([
    page.waitForRequest("/en"),
    openContentPage(page, "/en/blog/test-module-fixture"),
  ]);
  await Promise.all([
    page.waitForRequest("/en/blog"),
    page.waitForRequest("/en/projects"),
    page.getByRole("button", { name: "Toggle menu" }).tap(),
  ]);
  await expect(
    page.getByRole("dialog").getByRole("link", { name: "Files", exact: true })
  ).toHaveAttribute("data-astro-prefetch", "false");
});

test.describe("published badge previews", () => {
  test.use({ javaScriptEnabled: false });

  for (const locale of ["en", "ja", "zh"]) {
    test(`the Worker serves a visible badge without JavaScript in ${locale}`, async ({
      page,
    }) => {
      const response = await page.goto(`/${locale}`);
      expect(response?.status()).toBe(200);
      const badge = page.locator("lanyard-badge");
      test.skip(
        (await badge.count()) === 0,
        "The published hero has no badge."
      );

      const preview = badge.locator("[data-preview]");
      await expect(preview.locator("svg")).toBeVisible();
      const config = JSON.parse(
        (await badge.getAttribute("data-config")) ?? "{}"
      );
      await expect(
        preview.getByText(config.dictionary.badgeProfile.name, { exact: true })
      ).toBeVisible();
      await expect(badge.locator("canvas")).toHaveCount(0);
    });
  }
});

test("the strap extends behind the transparent header until the page scrolls", async ({
  page,
}) => {
  await openContentPage(page, "/en");
  const header = page.locator("#portfolio-header");
  const badge = page.locator("lanyard-badge").first();
  test.skip(
    (await badge.count()) === 0,
    "The published homepage has no badge."
  );
  await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  // The canvas bounds alone don't tell us whether the hero clips the strap.
  const behindHeader = await badge.evaluate((element) => {
    const { x, width } = element.getBoundingClientRect();
    const bar = document.querySelector("#portfolio-header");
    if (!bar) {
      throw new Error("Missing portfolio header");
    }
    const { top, height } = bar.getBoundingClientRect();
    const layers = document.elementsFromPoint(x + width / 2, top + height / 2);
    return (
      layers.includes(bar) && layers.indexOf(element) > layers.indexOf(bar)
    );
  });
  expect(behindHeader).toBe(true);
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  // WebKit can report the new offset before delivering the header's scroll event.
  const scrollTo = async (position: number) => {
    const offset = await page.evaluate(async (y) => {
      const scrolled = new Promise<void>((resolve) => {
        window.addEventListener("scroll", () => resolve(), { once: true });
      });
      window.scrollTo(0, y);
      await scrolled;
      return window.scrollY;
    }, position);
    expect(offset).toBe(position);
  };
  await scrollTo(100);
  await expect(header).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await scrollTo(0);
  await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("tapping the mobile menu keeps the brand and both controls in place without focusing close", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Only the mobile header has an overlay.");
  await openContentPage(page, "/en");
  const brand = page.locator("#portfolio-header nav > a");
  const position = await brand.boundingBox();
  const languageButton = page.getByRole("button", { name: "Switch language" });
  const themeButton = page.getByRole("button", { name: "Toggle theme" });
  const languagePosition = await languageButton.boundingBox();
  const themePosition = await themeButton.boundingBox();
  await page.getByRole("button", { name: "Toggle menu" }).tap();
  const dialog = page.getByRole("dialog", { name: "Main navigation" });
  await expect(dialog).toBeVisible();
  await expect(brand.locator("svg")).toBeVisible();
  await expect(brand.locator("span")).toBeVisible();
  expect(await brand.boundingBox()).toEqual(position);
  const backdrop = await dialog.evaluate((element) => {
    const style = getComputedStyle(element, "::backdrop");
    return [style.backgroundColor, style.backdropFilter];
  });
  expect(backdrop).toEqual(["rgba(0, 0, 0, 0)", "none"]);
  const close = dialog.getByRole("button", { name: "Close menu" });
  await expect(close).not.toBeFocused();
  expect(await languageButton.boundingBox()).toEqual(languagePosition);
  expect(await themeButton.boundingBox()).toEqual(themePosition);
  await themeButton.tap();
  await expect(page.locator("html")).toContainClass("light");
  await expect(close).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await languageButton.tap();
  const languages = dialog.getByRole("menu");
  await expect(languages).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(languages).toBeHidden();
  await expect(dialog).toBeVisible();
  await close.tap();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("banner").getByRole("button", { name: "Toggle theme" })
  ).toBeVisible();
});

test("clicking the mobile menu keeps the close button shaded and allows language changes", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "A mouse is needed to compare the hover shade.");
  await page.setViewportSize({ width: 567, height: 840 });
  await openContentPage(page, "/en/blog");
  await page.getByRole("button", { name: "Toggle menu" }).click();
  const dialog = page.getByRole("dialog", { name: "Main navigation" });
  const close = dialog.getByRole("button", { name: "Close menu" });
  await expect(close).not.toBeFocused();
  const language = dialog.getByRole("button", { name: "Switch language" });
  await language.hover();
  await expect(close).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const shade = await close.evaluate(
    (node) => getComputedStyle(node).backgroundColor
  );
  await expect(language).toHaveCSS("background-color", shade);
  await language.click();
  await dialog.locator('[role="menuitem"][lang="ja"]').click();
  await expect(page).toHaveURL("/ja/blog");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("the language picker announces the current locale without highlighting a row on click", async ({
  page,
}) => {
  const picker = page.locator("#languages");
  const current = picker.locator('[aria-current="page"]');
  const openPicker = async (locale: string) => {
    await expect(page).toHaveURL(`/${locale}/blog`);
    await page.locator('[aria-controls="languages"]').click();
    await expect(current).toHaveAttribute("lang", locale);
    await expect(picker).toBeFocused();
    const rows = picker.getByRole("menuitem");
    await expect(rows).toHaveCount(3);
    expect(
      await rows.evaluateAll((items) =>
        items.map((item) => getComputedStyle(item).backgroundColor)
      )
    ).toEqual(new Array<string>(3).fill("rgba(0, 0, 0, 0)"));
  };

  await openContentPage(page, "/ja/blog");
  await openPicker("ja");
  const english = picker.locator('[lang="en"]');
  await page.keyboard.press("Home");
  await expect(english).toBeFocused();
  await expect(current).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  await picker.locator('[lang="zh"]').click();
  await openPicker("zh");
  await english.click();
  await openPicker("en");
});

test("the GitHub calendar keeps its size and the latest day stays reachable", async ({
  page,
  isMobile,
}) => {
  // The calendar is visible from 48rem, including landscape phones.
  await page.setViewportSize(
    isMobile ? { width: 844, height: 390 } : { width: 1024, height: 768 }
  );
  const release = Promise.withResolvers<void>();
  await page.route("**/_server-islands/**", async (route) => {
    await release.promise;
    await route.continue();
  });

  const panel = page.locator('[data-slot="contributions-panel"]');
  const measure = () =>
    panel.evaluate((element) => [element.clientWidth, element.clientHeight]);
  let initialSize: number[];
  try {
    await page.goto("/en", { waitUntil: "domcontentloaded" });
    test.skip(
      (await page
        .locator(".hero-scene")
        .getByRole("link", { name: "GitHub", exact: true })
        .count()) === 0,
      "The published homepage has no GitHub profile."
    );
    await expect(panel.locator('[aria-busy="true"] svg')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    initialSize = await measure();
  } finally {
    release.resolve();
  }
  await expect(
    panel.getByRole("img", { name: "GitHub contributions" })
  ).toBeVisible();
  expect(await measure()).toEqual(initialSize);
  await panel.locator("rect[data-level]").last().click({ trial: true });
});

test("homepage project titles and chevrons align with opposite edges of their row", async ({
  page,
}) => {
  await openContentPage(page, "/en");
  const rows = page.locator(".project-option");
  test.skip(
    (await rows.count()) === 0,
    "No projects on the published homepage."
  );

  const offsets = await rows.evaluateAll((items) =>
    items.map((item) => {
      const row = item.getBoundingClientRect();
      const title = item.querySelector("button span")?.getBoundingClientRect();
      const icon = item.querySelector("button svg")?.getBoundingClientRect();
      if (!(title && icon)) {
        throw new Error("Missing project title or chevron");
      }
      return [
        Math.abs(title.left - row.left),
        Math.abs(row.right - icon.right),
      ];
    })
  );
  expect(Math.max(...offsets.flat())).toBeLessThanOrEqual(1);
});

for (const path of ["/en/blog", "/en/blog?q=astro&tag=design"]) {
  test(`blog filters have equal heights and aligned edges on ${path}`, async ({
    page,
    isMobile,
  }) => {
    await openContentPage(page, path);
    await expect(page.getByRole("combobox", { name: "Topic" })).toHaveCSS(
      "appearance",
      "none"
    );
    const controls = page
      .getByRole("search")
      .locator("input, select, button, a");
    await expect(controls).toHaveCount(path.includes("?") ? 4 : 3);
    const boxes = await controls.evaluateAll((fields) =>
      fields.map((field) => {
        const { height, left, right, top } = field.getBoundingClientRect();
        return { height, left, right, top };
      })
    );
    const [search, topic, submit] = boxes;
    expect(search.height).toBeGreaterThanOrEqual(44);
    expect(boxes.map((box) => box.height)).toEqual(
      boxes.map(() => search.height)
    );
    const offsets = isMobile
      ? [
          topic.left - search.left,
          topic.right - search.right,
          submit.left - search.left,
        ]
      : boxes.map((box) => box.top - search.top);
    expect(Math.max(...offsets.map(Math.abs))).toBeLessThanOrEqual(1);
  });
}
