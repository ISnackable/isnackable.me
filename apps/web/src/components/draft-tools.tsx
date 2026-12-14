import { VisualEditingComponent } from "@sanity/astro/visual-editing/component";
import {
  perspectiveCookieName,
  variantCookieName,
} from "@sanity/preview-url-secret/constants";
import { useEffect, useState } from "react";
import { DisableDraftMode } from "./disable-draft-mode";

async function updatePreference(name: string, value?: string) {
  const encoded = value ? encodeURIComponent(value) : undefined;
  if ((await cookieStore.get(name))?.value === encoded) {
    return false;
  }
  if (encoded) {
    await cookieStore.set({ name, value: encoded, path: "/", sameSite: "lax" });
  } else {
    await cookieStore.delete({ name, path: "/" });
  }
  return true;
}

export async function syncPreviewPreferences(
  perspective: string,
  variant?: string
) {
  const changes = await Promise.all([
    updatePreference(perspectiveCookieName, perspective),
    updatePreference(variantCookieName, variant),
  ]);
  if (changes.some(Boolean)) {
    window.location.reload();
  }
}

/** Only mounted on authenticated preview pages. Studio refresh events reload SSR data. */
export function DraftTools() {
  const [perspective, setPerspective] = useState<string>();
  const [variant, setVariant] = useState<string>();

  // Sanity dispatches both callbacks together. Refresh once after both cookies settle.
  useEffect(() => {
    if (perspective) {
      syncPreviewPreferences(perspective, variant);
    }
  }, [perspective, variant]);

  return (
    <>
      <VisualEditingComponent
        onPerspectiveChange={(value) => setPerspective(String(value))}
        onVariantChange={setVariant}
      />
      <DisableDraftMode />
    </>
  );
}
