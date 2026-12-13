import { VisualEditingComponent } from "@sanity/astro/visual-editing/component";
import {
  perspectiveCookieName,
  variantCookieName,
} from "@sanity/preview-url-secret/constants";
import { DisableDraftMode } from "./disable-draft-mode";

async function updatePreference(name: string, value: string) {
  const encoded = encodeURIComponent(value);
  if (((await cookieStore.get(name))?.value ?? "") === encoded) {
    return;
  }
  await cookieStore.set({ name, value: encoded, path: "/", sameSite: "lax" });
  window.location.reload();
}

/** Only mounted on authenticated preview pages. Studio refresh events reload SSR data. */
export function DraftTools() {
  return (
    <>
      <VisualEditingComponent
        onPerspectiveChange={(perspective) =>
          updatePreference(perspectiveCookieName, String(perspective))
        }
        onVariantChange={(variant) =>
          updatePreference(variantCookieName, variant ?? "")
        }
      />
      <DisableDraftMode />
    </>
  );
}
