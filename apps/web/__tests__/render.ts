import { experimental_AstroContainer as AstroContainer } from "astro/container";

export async function render(
  component: Parameters<AstroContainer["renderToString"]>[0],
  props: Record<string, unknown>,
) {
  const container = await AstroContainer.create();

  return (await container.renderToString(component, { props })).trim();
}
