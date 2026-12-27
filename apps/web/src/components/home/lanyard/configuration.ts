import { z } from "zod/mini";

/** The controller reads this data on mount and whenever Presentation changes it. */
export const badgeConfiguration = z.object({
  avatarUrl: z.optional(z.string()),
  fov: z.number(),
  dictionary: z.object({
    badgeProfile: z.object({
      details: z.array(z.string()),
      handle: z.string(),
      name: z.string(),
      pass: z.string(),
      status: z.string(),
      summary: z.string(),
    }),
    cardBackProfile: z.object({
      description: z.string(),
      footer: z.string(),
      subtitle: z.string(),
      title: z.string(),
    }),
  }),
});

export type BadgeConfiguration = z.infer<typeof badgeConfiguration>;
export type LanyardDictionary = BadgeConfiguration["dictionary"];
