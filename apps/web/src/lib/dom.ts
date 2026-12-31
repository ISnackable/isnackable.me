/** Use for elements that are part of a component's required markup. */
export function requireElement<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
): T {
  const element = root.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing required element ${selector}`);
  }

  return element;
}
