import { portraitUrl, urlFor } from "@repo/cms/content/images";
import type { HeroSectionContent } from "@repo/cms/content/pages";
import { githubUsername, httpsUrl } from "@repo/cms/content/site";
import { contentText } from "@repo/cms/content/text";
import type { PortfolioDictionary } from "@repo/internationalization/dictionaries";
import { stegaClean } from "@sanity/client/stega";
import type { BadgeConfiguration } from "./lanyard/configuration";
import type { Track } from "./music/player";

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
): BadgeConfiguration {
  return {
    avatarUrl: portraitUrl(badge.portrait),
    dictionary: stegaClean({
      badgeProfile: {
        name: contentText(badge.displayName) || copy.placeholderName,
        status: badge.status ?? "",
        pass: badge.pass ?? "",
        handle: badge.handle ?? "",
        summary: badge.summary ?? "",
        details: badge.details ?? [],
      },
      cardBackProfile: {
        title: badge.backTitle ?? "",
        subtitle: badge.backSubtitle ?? "",
        description: badge.backDescription ?? "",
        footer: copy.flipBack,
      },
    }),
  };
}

function getTracks(hero: HeroSectionContent): Track[] {
  return (hero.tracks ?? []).flatMap((track) => {
    const src = httpsUrl(track.url);
    const title = stegaClean(contentText(track.title));
    const artist = stegaClean(contentText(track.artist));
    if (!src || !title || !artist || !track.cover?.asset) {
      return [];
    }
    const asset = track.cover.asset;
    if (asset._id.endsWith("-svg")) {
      return [{ title, artist, src, cover: urlFor(asset._id).url() }];
    }
    const artwork = urlFor(track.cover).fit("crop").auto("format").quality(75);
    return [
      {
        title,
        artist,
        src,
        cover: artwork.size(240, 240).url(),
        coverSrcSet: [160, 240, 320, 480, 640]
          .map((width) => `${artwork.size(width, width).url()} ${width}w`)
          .join(", "),
      },
    ];
  });
}
