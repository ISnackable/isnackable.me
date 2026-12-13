import { z } from "zod";

const schema = z.object({
  KV_REST_API_URL: z.url({ protocol: /^https$/ }).optional(),
  KV_REST_API_TOKEN: z.string().min(1).optional(),
});

export const keys = () =>
  schema.parse({
    KV_REST_API_URL: process.env.KV_REST_API_URL || undefined,
    KV_REST_API_TOKEN: process.env.KV_REST_API_TOKEN || undefined,
  });
