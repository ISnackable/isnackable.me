import { useIsPresentationTool } from "@sanity/visual-editing/react";

export function DisableDraftMode() {
  if (useIsPresentationTool() !== false) {
    return null;
  }
  return (
    <a
      className="fixed right-4 bottom-4 z-50 rounded-full bg-red-500 px-4 py-2 font-semibold text-sm text-white shadow-lg hover:bg-red-600"
      href="/api/draft-mode/disable"
    >
      Disable Draft Mode
    </a>
  );
}
