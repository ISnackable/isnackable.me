import { expect, test } from "@playwright/test";
import en from "../../packages/internationalization/messages/en.json" with { type: "json" };
import ja from "../../packages/internationalization/messages/ja.json" with { type: "json" };
import zh from "../../packages/internationalization/messages/zh.json" with { type: "json" };
import { webOrigin } from "../fixtures/browser-servers.mjs";
import { openContentPage } from "./content-page";

const dictionaries = { en, ja, zh };

const HTTP_URL = /^https?:\/\//;
const THEME_CLASS = /dark|light/;
const DARK_CLASS = /dark/;
const LIGHT_CLASS = /light/;
const JAPANESE_ROUTE = /\/ja$/;
const STUDIO_SCRIPT = /component-url="(\/_astro\/studio-component[^"]+\.js)"/;
const JAVASCRIPT_CONTENT_TYPE = /javascript/;

for (const locale of ["en", "ja", "zh"] as const) {
  test(`homepage renders and hydrates in ${locale}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(`/${locale}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.locator(`header a[href="/${locale}/blog"]`)).toHaveCount(
      1
    );
    await expect(
      page.locator(`header a[href="/${locale}/projects"]`)
    ).toHaveCount(1);
    await page
      .getByRole("button", {
        name: dictionaries[locale].common.header.toggleTheme,
      })
      .click();
    await expect(page.locator("html")).toHaveClass(THEME_CLASS);
    expect(errors).toEqual([]);
  });
}

test("theme selection persists after reload", async ({ page }) => {
  await page.goto("/en");
  const root = page.locator("html");
  await expect(root).toHaveClass(THEME_CLASS);
  const wasDark = await root.evaluate((element) =>
    element.classList.contains("dark")
  );
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(root).toHaveClass(wasDark ? LIGHT_CLASS : DARK_CLASS);
  await page.reload();
  await expect(root).toHaveClass(wasDark ? LIGHT_CLASS : DARK_CLASS);
});

test("homepage content remains readable with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openContentPage(page, "/en");
  const sections = page.locator(".section-reveal");
  test.skip(
    (await sections.count()) === 0,
    "Add a content section to the Home page builder to exercise reveal styling."
  );
  for (const section of await sections.all()) {
    await expect(section).toHaveCSS("opacity", "1");
    await expect(section).toHaveCSS("transform", "none");
  }
  const signature = page.locator("#canvas[role='img']");
  if (await signature.count()) {
    await expect(signature.locator(":scope > g")).toHaveCSS(
      "mask-image",
      "none"
    );
    for (const stroke of await signature.locator(":scope > path").all()) {
      await expect(stroke).toHaveCSS("display", "none");
    }
  }
});

test("language switcher changes the route and page language", async ({
  page,
}) => {
  await page.goto("/en");
  await page.getByRole("button", { name: "Switch language" }).click();
  await page.getByRole("menuitem", { name: "日本語" }).click();
  await expect(page).toHaveURL(JAPANESE_ROUTE);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.locator('header a[href="/ja/blog"]')).toHaveCount(1);
});

test("content indexes and résumé render without framework hydration", async ({
  page,
}) => {
  for (const route of ["/en/blog", "/en/projects", "/en/resume"]) {
    // Each navigation uses the same browser page.
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await expect(page.locator("astro-island")).toHaveCount(0);
  }
});

test("project showcases keep their cover visible beside desktop copy and above mobile copy", async ({
  page,
  isMobile,
}) => {
  await openContentPage(page, "/en/projects");
  const card = page.locator('a[href^="/en/projects/"]').first();
  test.skip(
    (await card.count()) === 0,
    "Publish a project to exercise its showcase."
  );
  await expect(card).toHaveAttribute("data-astro-prefetch", "hover");
  const image = card.locator(".content-image");
  const heading = card.getByRole("heading");
  await expect(image).toBeVisible();
  const imageBounds = await image.boundingBox();
  const headingBounds = await heading.boundingBox();
  expect(imageBounds).not.toBeNull();
  expect(headingBounds).not.toBeNull();
  expect(imageBounds?.width).toBeGreaterThan(150);
  if (isMobile) {
    expect(imageBounds?.y).toBeLessThan(headingBounds?.y ?? 0);
  } else {
    expect(imageBounds?.x).toBeGreaterThan(headingBounds?.x ?? 0);
  }
});

for (const [path, locale] of [
  ["/404", "en"],
  ["/example.php", "en"],
  ["/missing-page", "en"],
  ["/en/blog/__upgrade-regression-missing__", "en"],
  ["/ja/projects/__upgrade-regression-missing__", "ja"],
  ["/zh/legal/__upgrade-regression-missing__", "zh"],
] as const) {
  test(`${path} renders the standalone localized 404`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    expect(await response?.headerValue("cache-tag")).toBeNull();
    const { errors } = dictionaries[locale].web;
    await expect(page).toHaveTitle(errors.notFoundTitle);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex"
    );
    await expect(page.getByRole("banner")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expect(page.locator("#sanity-live, #exit-preview")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: errors.notFoundTitle })
    ).toBeFocused();
    await expect(page.getByRole("link", { name: errors.home })).toHaveAttribute(
      "href",
      `/${locale}`
    );
  });
}

for (const [locale, dictionary] of Object.entries(dictionaries)) {
  test(`unmatched ${locale} URLs use the standalone 404 with keyboard recovery`, async ({
    page,
  }) => {
    const response = await page.goto(`/${locale}/missing-portfolio-page/test`);
    expect(response?.status()).toBe(404);
    const { errors } = dictionary.web;
    const heading = page.getByRole("heading", { name: errors.notFoundTitle });
    const home = page.getByRole("link", { name: errors.home });

    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("banner")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expect(heading).toBeFocused();
    await expect(home).toHaveAttribute("href", `/${locale}`);
    await page.keyboard.press("Tab");
    await expect(home).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`/${locale}`);
  });
}

for (const collection of ["blog", "projects"]) {
  test(`homepage ${collection} links prefetch on focus, open full pages and support browser back`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await openContentPage(page, "/en");
    const article =
      collection === "blog"
        ? page
            .locator('main a[href^="/en/blog/"]')
            .filter({ has: page.getByRole("heading", { level: 3 }) })
            .first()
        : page
            .getByRole("region", { name: "Project preview" })
            .getByRole("link", { name: "Explore project", exact: true });
    test.skip(
      (await article.count()) === 0,
      `Include published ${collection} content in Home to exercise homepage links.`
    );
    await expect(article).toBeVisible();
    await expect(article).toHaveAttribute("data-astro-prefetch", "hover");
    const href = await article.getAttribute("href");
    const title =
      collection === "blog"
        ? await article.getByRole("heading").textContent()
        : await page.locator("[data-preview-title]").textContent();
    if (!href) {
      throw new Error("Missing homepage link destination");
    }
    await Promise.all([page.waitForRequest(href), article.focus()]);
    await article.click();
    await expect(page).toHaveURL(href);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      title?.trim() ?? ""
    );
    await expect(page.locator("[data-article-body]")).toHaveCSS(
      "line-height",
      "33.25px"
    );
    await page.goBack();
    await expect(page).toHaveURL("/en");
    await expect(article).toBeVisible();
    await expect(article).toHaveAttribute("href", href);
    expect(errors).toEqual([]);
  });
}

test("portfolio and Files redirect trailing slashes to canonical paths", async ({
  request,
}) => {
  const urls = [`${webOrigin}/en`, `${webOrigin}/en/files`];
  await Promise.all(
    urls.map(async (url) => {
      const response = await request.get(`${url}/`, { maxRedirects: 0 });
      expect(response.status()).toBe(308);
      expect(new URL(response.headers().location, url).href).toBe(url);
    })
  );
});

for (const path of ["/studio", "/studio/", "/studio/presentation"]) {
  test(`Studio serves its shell and scripts at ${path}`, async ({
    request,
  }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(response.headers()["x-robots-tag"]).toContain("noindex");
    expect(html).toContain("Sanity Studio");
    const script = html.match(STUDIO_SCRIPT)?.[1] ?? "";
    expect(script).toBeTruthy();
    const asset = await request.get(script);
    expect(asset.status()).toBe(200);
    expect(asset.headers()["content-type"]).toMatch(JAVASCRIPT_CONTENT_TYPE);
  });
}

test.describe("portfolio sharing metadata", () => {
  for (const path of ["/en", "/en/blog", "/en/projects"]) {
    test(`${path} declares a canonical URL and share image`, async ({
      page,
    }) => {
      const documentResponse = await page.goto(path);
      expect(documentResponse?.status()).toBe(200);
      const head = (await documentResponse?.text())?.split("</head>", 1)[0];
      expect(head).not.toContain('property="twitter:card"');
      expect(head).toContain(
        'name="twitter:card" content="summary_large_image"'
      );

      const canonical = page.locator('link[rel="canonical"]');
      await expect(canonical).toHaveAttribute("href", HTTP_URL);
      expect(
        new URL((await canonical.getAttribute("href")) ?? "").pathname
      ).toBe(path);

      const imageTag = page.locator('meta[property="og:image"]');
      await expect(imageTag).toHaveCount(1);
      await expect(imageTag).toHaveAttribute("content", HTTP_URL);
      const image = (await imageTag.getAttribute("content")) ?? "";
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
        "content",
        image
      );

      const { pathname, search } = new URL(image);
      if (pathname.startsWith(`${path}/opengraph-image`)) {
        const response = await page.request.get(`${pathname}${search}`);
        expect(response.status()).toBe(200);
        expect(response.headers()["content-type"]).toBe("image/png");
      }
    });
  }
});

test("robots and sitemap expose valid site URLs", async ({ request }) => {
  const [robots, sitemap] = await Promise.all([
    request.get("/robots.txt"),
    request.get("/sitemap.xml"),
  ]);
  expect(robots.status()).toBe(200);
  expect(sitemap.status()).toBe(200);
  const [directives, urls] = await Promise.all([robots.text(), sitemap.text()]);
  for (const body of [directives, urls]) {
    expect(body).not.toContain("https://http");
    expect(body).not.toContain("undefined");
  }

  expect(directives.split("\n")).toEqual(
    expect.arrayContaining([
      "User-Agent: *",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /studio",
      "Disallow: /files",
      "Disallow: /en/files",
      "Disallow: /ja/files",
      "Disallow: /zh/files",
    ])
  );
});
