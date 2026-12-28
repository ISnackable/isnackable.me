import type { PreviewPerspective } from "@repo/cms/server/preview-session";
import { previewPrefix } from "@repo/config/routes";
import {
  VisualEditingComponent,
  type VisualEditingOptions,
} from "@sanity/astro/visual-editing/component";
import { useCallback, useState } from "react";

export function PreviewEditor({
  perspective,
}: {
  perspective: PreviewPerspective;
}) {
  const [failed, setFailed] = useState(false);
  const change = useCallback<
    NonNullable<VisualEditingOptions["onPerspectiveChange"]>
  >(
    (next) => {
      // Presentation announces its current perspective on connection, including after a reload.
      if (String(next) === String(perspective)) {
        return;
      }
      fetch(`${previewPrefix}/perspective`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perspective: next }),
      })
        .then((response) => {
          if (response.status === 204) {
            location.reload();
          } else {
            setFailed(true);
          }
        })
        .catch(() => setFailed(true));
    },
    [perspective]
  );
  return (
    <>
      <VisualEditingComponent onPerspectiveChange={change} zIndex={100} />
      {failed && (
        <p
          className="fixed bottom-4 left-4 z-50 rounded-md bg-destructive p-2 text-white"
          role="alert"
        >
          Unable to switch perspective. Reopen Presentation.
        </p>
      )}
    </>
  );
}
