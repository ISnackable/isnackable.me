import { z } from "zod";

const schema = z.object({
  FILES_BASE_DIRECTORY: z.string().min(1).optional(),
  FILES_CLIENT_ID: z.uuid().optional(),
  FILES_CLIENT_SECRET: z.string().min(1).optional(),
  FILES_TENANT_ID: z.uuid().optional(),
  FILES_CONTENT_HOSTS: z.string().min(1).optional(),
  FILES_SIGNING_SECRET: z.string().min(32).optional(),
  FILES_PROTECTED_FOLDERS: z.string().min(1).optional(),
});

export const env = schema.parse(
  Object.fromEntries(
    Object.keys(schema.shape).map((key) => [key, process.env[key] || undefined])
  )
);
