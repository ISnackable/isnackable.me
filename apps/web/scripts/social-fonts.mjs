import { copyFile, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";

// Serve the actual font files as static assets instead of bundling them in the Worker.
const output = join(import.meta.dirname, "../public/social-fonts");
await mkdir(output, { recursive: true });

async function stageFonts(family, pattern) {
  const source = join(
    import.meta.dirname,
    "../node_modules/@fontsource",
    family,
    "files"
  );
  const files = (await readdir(source)).filter((name) => pattern.test(name));
  await Promise.all(
    files.map((name) => copyFile(join(source, name), join(output, name)))
  );
}

await Promise.all([
  stageFonts("arimo", /-latin(?:-ext)?-[47]00-normal\.woff$/),
  stageFonts("noto-sans-jp", /-\d+-700-normal\.woff$/),
  stageFonts("noto-sans-sc", /-\d+-700-normal\.woff$/),
]);
