# OneDrive sharing

**Every file under `FILES_BASE_DIRECTORY` is public.** Move private files outside
that folder before connecting. A nonempty `FILES_PROTECTED_FOLDERS` blocks
publishing. Clear it only after reviewing the folder.

## Connect the owner

1. [Register a Microsoft Entra app](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app).
   Choose personal Microsoft accounts for a personal drive or a single tenant for
   work or school. Register `http://localhost:8765/onedrive/callback` as a **Web** redirect.
2. Add delegated Graph `Files.Read` permission and create a client secret.
   The connection uses authorization code flow with PKCE and `offline_access`.
3. Set the following in `apps/web/.env.local` using the [example](../apps/web/.env.example) and in
   Worker settings. Store these as [Worker secrets](development.md#deploy-to-cloudflare-workers) so they survive deployments.

   | Variable | Value |
   | --- | --- |
   | `FILES_BASE_DIRECTORY` | Path from the owner's OneDrive root, such as `Public/Shared` |
   | `FILES_CLIENT_ID` | Application (client) ID |
   | `FILES_CLIENT_SECRET` | Original secret **Value** |
   | `FILES_TENANT_ID` | Directory (tenant) ID for work or school, empty for personal accounts |
   | `FILES_SIGNING_SECRET` | Random value generated with `openssl rand -base64 32` |
   | `KV_REST_API_URL` | Upstash Redis HTTPS REST endpoint |
   | `KV_REST_API_TOKEN` | Upstash Redis read/write token |

4. From the repository root, run `pnpm --filter @repo/files connect:onedrive "sample.txt"`.
   Replace `sample.txt` with a file relative to the public folder. Sign in as the owner.
   The command verifies the download and stores encrypted credentials, folder identifiers
   and the verified download host in Redis. Reconnect after changing the folder or
   signing secret, or when Microsoft requires sign-in.
5. Open `/files`. Test a nested folder, preview, direct download and ZIP. If Microsoft
   uses additional content or thumbnail hosts, allow only their exact hostnames in
   `FILES_CONTENT_HOSTS`, separated by commas.

## Downloads

The browser assembles ZIPs from individually authorized listing and file requests.
Each request counts toward the Worker allowance. A ZIP can contain up to 200 selected
paths, 800 entries including folders and 500 MB of file content. Keep the page open
until the download starts. On low-memory devices, use smaller batches or direct links.
