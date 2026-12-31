import { siteUrl } from "@/lib/site-url";
import { renderSocialCard } from "@/server/seo/social-image";

export function GET() {
  return renderSocialCard(
    {
      brand: "OneDrive Index",
      description: "Browse and download files.",
      host: siteUrl.hostname,
      label: "Files",
      title: "OneDrive Index",
    },
    "en",
  );
}
