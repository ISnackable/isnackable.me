import { getImageUrl } from "@repo/cms/components/sanity-image";
import { urlFor } from "@repo/cms/content/images";
import type { HeroSectionContent } from "@repo/cms/content/pages";
import { githubUsername, httpsUrl } from "@repo/cms/content/site";
import { contentText } from "@repo/cms/content/text";
import type { PortfolioDictionary } from "@repo/internationalization";
import { stegaClean } from "@sanity/client/stega";
import { getLanyardPreview } from "@/lib/lanyard-previews";
import { LANYARD_HERO_FOV } from "./lanyard-preview";
import { lanyardDictionary } from "./lanyard-profile";
import type { Track } from "./music-player";

type HomeCopy = PortfolioDictionary["web"]["home"];

export function getHeroContent(
  hero: HeroSectionContent,
  copy: HomeCopy,
  github: string
) {
  const name = contentText(hero.displayName) || copy.hero.placeholderName;
  const badge = hero.badge && getBadge(hero.badge, copy.lanyard);
  const username = githubUsername(github);
  const collagePhotos = (hero.gallery ?? []).filter(
    (photo) => photo.asset?.url
  );
  const folderItems = (hero.folderItems ?? [])
    .filter(
      (item) =>
        item.document &&
        contentText(item.document.title) &&
        contentText(item.document.slug) &&
        ["project", "post"].includes(item.document._type)
    )
    .slice(0, 3);
  const tracks = getTracks(hero);
  const hasDecorations = [
    badge,
    hero.featureImage?.asset,
    hero.sticker?.asset,
    collagePhotos.length,
    folderItems.length,
    tracks.length,
    username,
    contentText(hero.terminalUser),
  ].some(Boolean);

  return {
    name,
    badge,
    username,
    collagePhotos,
    folderItems,
    tracks,
    hasDecorations,
    folderLabel: stegaClean(contentText(hero.folderLabel) || copy.folder.label),
  };
}

function getBadge(
  badge: NonNullable<HeroSectionContent["badge"]>,
  copy: HomeCopy["lanyard"]
) {
  const dictionary = lanyardDictionary(
    badge,
    copy.placeholderName,
    copy.flipBack
  );
  const avatarUrl = httpsUrl(getImageUrl(badge.portrait, 512, 512));
  const preview = getLanyardPreview(dictionary, avatarUrl);
  return {
    avatarUrl: preview?.portrait ?? avatarUrl,
    dictionary,
    fov: LANYARD_HERO_FOV,
    preview,
  };
}

function getTracks(hero: HeroSectionContent): Track[] {
  return (hero?.tracks ?? []).flatMap((track) => {
    const src = httpsUrl(track.url);
    const coverImage = track.cover?.asset
      ? urlFor(track.cover).fit("crop").auto("format").quality(75)
      : undefined;
    const cover = httpsUrl(coverImage?.width(240).height(240).url());
    return src && cover && contentText(track.title) && contentText(track.artist)
      ? [
          {
            title: stegaClean(track.title ?? ""),
            artist: stegaClean(track.artist ?? ""),
            src,
            cover,
            coverSrcSet: [160, 240, 320, 480, 640]
              .map(
                (width) =>
                  `${coverImage?.width(width).height(width).url()} ${width}w`
              )
              .join(", "),
          },
        ]
      : [];
  });
}
