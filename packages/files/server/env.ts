import { z } from "zod";

const schema = z.object({
  FILES_BASE_DIRECTORY: z.string().min(1),
  FILES_CLIENT_ID: z.uuid(),
  FILES_CLIENT_SECRET: z.string().min(1),
  FILES_TENANT_ID: z.uuid().optional(),
  FILES_CONTENT_HOSTS: z.string().min(1).optional(),
  FILES_SIGNING_SECRET: z.string().min(32),
  FILES_PROTECTED_FOLDERS: z.string().min(1).optional(),
});

export function readFilesEnv() {
  const values = Object.fromEntries(
    Object.keys(schema.shape).map((key) => [key, process.env[key] || undefined]),
  );

  return schema.safeParse(values).data;
}
