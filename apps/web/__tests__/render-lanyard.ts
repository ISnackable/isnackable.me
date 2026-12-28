import { getViteConfig } from "astro/config";
import { createServer } from "vite";
import { fixtureDictionary } from "./fixtures/lanyard-data.ts";
import { render } from "./render.ts";

/** Render the original badge markup with the same CSS module names as bundleBrowser. */
export async function lanyardMarkup() {
  const root = import.meta.dirname + "/..";
  const config = await getViteConfig(
    {
      root,
      server: { middlewareMode: true, ws: false, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    },
    { configFile: false, root, logLevel: "error" }
  )({ command: "serve", mode: "test" });
  const server = await createServer({
    ...config,
    configFile: false,
    css: {},
    plugins: config.plugins?.filter(
      (plugin) =>
        !(plugin && "name" in plugin && plugin.name === "astro:server")
    ),
  });
  try {
    const component = await server.ssrLoadModule(
      "/src/components/home/lanyard/Lanyard.astro"
    );
    async function renderLanyard(
      avatarUrl?: string,
      profile = fixtureDictionary.badgeProfile
    ) {
      // The fixture starts its instrumented controller only after observing worker startup.
      const html = await render(component.default, {
        dictionary: { ...fixtureDictionary, badgeProfile: profile },
        avatarUrl,
      });
      return html.split("<script")[0];
    }
    return {
      plain: await renderLanyard(),
      portrait: await renderLanyard("https://lanyard.test/portrait.png"),
      vector: await renderLanyard("https://lanyard.test/portrait.svg", {
        ...fixtureDictionary.badgeProfile,
        name: "Alexandra Tanaka",
        summary: "デザイン\n中文",
      }),
    };
  } finally {
    await server.close();
  }
}
