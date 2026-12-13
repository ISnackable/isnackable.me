import type { DocumentFormat } from "@files/lib/files/preview";
import { siteConfig } from "@repo/config/site";
import { useTheme } from "@repo/design-system/client";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { Component, lazy, type ReactNode, Suspense, useState } from "react";

// Viewers are only mounted after the browser loads the listing.
const PdfViewer = import.meta.env.SSR
  ? () => null
  : lazy(() =>
      import("@repo/design-system/components/extend/pdf-viewer").then(
        (module) => ({
          default: module.PDFViewer,
        })
      )
    );
const WordViewer = import.meta.env.SSR
  ? () => null
  : lazy(() =>
      import("@repo/design-system/components/extend/docx-viewer").then(
        (module) => ({ default: module.DocxViewerPreview })
      )
    );
const ExcelViewer = import.meta.env.SSR
  ? () => null
  : lazy(() =>
      import("@repo/design-system/components/extend/xlsx-viewer").then(
        (module) => ({ default: module.XlsxViewerPreview })
      )
    );
const PowerPointViewer = import.meta.env.SSR
  ? () => null
  : lazy(() =>
      import("@repo/design-system/components/extend/pptx-viewer").then(
        (module) => ({ default: module.PptxViewerPreview })
      )
    );

// biome-ignore lint/style/useReactFunctionComponents: React error boundaries require a class.
class ViewerBoundary extends Component<
  {
    readonly children: ReactNode;
    readonly fallback: ReactNode;
  },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function DocumentViewer({
  fallback,
  fileName,
  format,
  src,
}: {
  readonly fallback: ReactNode;
  readonly fileName: string;
  readonly format: DocumentFormat;
  readonly src: string;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const theme = {
    isDark: resolvedTheme === "dark",
    onIsDarkChange: (isDark: boolean) => setTheme(isDark ? "dark" : "light"),
  };
  const document = { fileName, showDownload: false, showUpload: false, src };

  let viewer: ReactNode;
  switch (format) {
    case "docx":
      viewer = <WordViewer {...document} {...theme} />;
      break;
    case "pptx":
      viewer = (
        <PowerPointViewer defaultThumbnailSidebarOpen={false} {...document} />
      );
      break;
    case "xlsx":
      viewer = <ExcelViewer className="h-full" {...document} {...theme} />;
      break;
    default:
      viewer = (
        <PdfViewer
          defaultZoom="fit-width"
          wasmSrc={`${siteConfig.files.assetPrefix}/viewers/pdfium.wasm`}
          {...document}
        />
      );
  }

  return (
    <ViewerBoundary fallback={fallback}>
      <section
        aria-label={fileName}
        className="relative isolate h-[min(75svh,56rem)] min-h-80 overflow-hidden rounded-xl border bg-card"
      >
        <Skeleton
          aria-hidden
          className="absolute inset-0 -z-10 rounded-none motion-reduce:animate-none"
        />
        <Suspense fallback={null}>{viewer}</Suspense>
      </section>
    </ViewerBoundary>
  );
}

export function MediaViewer({
  fallback,
  name,
  kind,
  src,
}: {
  readonly fallback: ReactNode;
  readonly name: string;
  readonly kind: "audio" | "image" | "video";
  readonly src: string;
}) {
  const [failed, setFailed] = useState(false);
  const onError = () => setFailed(true);
  if (failed) {
    return fallback;
  }
  if (kind === "image") {
    return (
      <div className="grid min-h-56 place-items-center rounded-xl border bg-muted p-3 sm:p-6">
        {/* biome-ignore lint/correctness/useImageSize lint/a11y/noNoninteractiveElementInteractions: Dimensions are unavailable and onError provides a fallback for the authenticated image. */}
        <img
          alt={name}
          className="max-h-[75svh] max-w-full object-contain"
          onError={onError}
          src={src}
        />
      </div>
    );
  }
  if (kind === "audio") {
    return (
      <div className="rounded-xl border bg-card p-4">
        {/* biome-ignore lint/a11y/useMediaCaption: User-supplied audio may lack a paired transcript. */}
        <audio
          aria-label={name}
          className="w-full"
          controls
          onError={onError}
          preload="metadata"
          src={src}
        />
      </div>
    );
  }
  return (
    // biome-ignore lint/a11y/useMediaCaption: User-supplied video may lack a paired subtitle file.
    <video
      aria-label={name}
      className="mx-auto aspect-video max-h-[75svh] w-full rounded-xl bg-black object-contain"
      controls
      onError={onError}
      playsInline
      preload="metadata"
      src={src}
    />
  );
}
