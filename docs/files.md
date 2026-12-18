# OneDrive sharing

The portfolio works without a OneDrive connection. The Files page at
`/files` shows a setup message until the owner connects a drive. Astro serves
the page, previews and downloads through the same Cloudflare Worker as the
portfolio. No separate Files deployment is needed.

`@repo/files` owns `ui/` for browsing and lazy file viewers, `contracts/` for
paths, formats, limits and error types, and `server/` for the OneDrive and
Upstash clients, access checks and security headers. ZIP generation runs in
the browser and loads only when a visitor starts a folder or multi-file download.
Astro routes in `apps/web/src/pages/api/files` expose the server operations.
Vite bundles the PDF engine as a local asset. These routes bypass reader caching.

**Everything inside the selected folder is public.** Move private files
outside it first. A nonempty `FILES_PROTECTED_FOLDERS` setting blocks
publishing. Clear it only after checking the folder contents.

## Connect the owner account

1. [Register an application in Microsoft Entra](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app).
   For a personal OneDrive, choose **Personal Microsoft accounts only**.
   For work or school, choose **Accounts in this organizational directory
   only**. Under **Authentication → Add a platform → Web**, register
   `http://localhost:8765/onedrive/callback`.
2. Add delegated Microsoft Graph `Files.Read` permission and create a client
   secret under **Certificates & secrets**. The sign-in requests
   `offline_access` to refresh delegated access after the owner signs out.
3. Set these variables in `apps/web/.env.local` using the
   [web environment example](../apps/web/.env.example). Configure the same
   values in Cloudflare Worker settings for deployment. Store the client
   secret, signing secret and Redis token as Worker secrets.

   | Variable | Value |
   | --- | --- |
   | `FILES_BASE_DIRECTORY` | Path from the owner's OneDrive root, such as `Public/Shared` |
   | `FILES_CLIENT_ID` | Application (client) ID |
   | `FILES_CLIENT_SECRET` | Original secret **Value** |
   | `FILES_TENANT_ID` | Directory (tenant) ID for work or school, empty for personal accounts |
   | `FILES_SIGNING_SECRET` | Random value generated with `openssl rand -base64 32` |
   | `KV_REST_API_URL` | Upstash Redis HTTPS REST endpoint |
   | `KV_REST_API_TOKEN` | Upstash Redis read/write token |

4. Run the following from the repository root on your local computer. Replace
   `sample.txt` with the path of a public file relative to the selected folder.

   ```sh
   pnpm --filter @repo/files connect:onedrive "sample.txt"
   ```

   Sign in with the account that owns the folder. The command checks the
   folder and sample download, then stores the encrypted credentials, drive
   and folder identifiers, and verified download hostname in Redis.
5. Run `pnpm dev`, visit [Files](http://localhost:3001/files), and try the
   sample download. If Microsoft uses additional download or thumbnail hosts,
   list their exact hostnames in `FILES_CONTENT_HOSTS`, separated by commas.

Run the connection command once when migrating to Cloudflare. The new Worker
uses OAuth authorization code flow with PKCE and a new encrypted Redis record.
Reconnect if you move or replace the folder, change the signing secret or
Microsoft requires a new sign-in.

## Verify public access

Check a nested folder, a file preview, a direct download link, a range request
and a nested ZIP. Verify that cancelling a ZIP stops the download and that a
failed file fetch leaves no partial archive.

## Browser ZIP downloads

Files loads `client-zip` on demand. The browser lists each folder using
`/api/files/browse` and follows its signed pagination cursors. It then reads
one file at a time from `/api/files/content`. The Worker verifies the current
public path on every file request. Microsoft credentials and signed download
URLs stay on the server. No Worker invocation walks an entire tree.

ZIPs allow up to 200 selected paths, 800 total entries including folders and
500 MB of file content. The browser checks known sizes before fetching files
and counts actual bytes as it builds the ZIP. It saves the completed blob only
after all files succeed. Stay in the folder while preparing the ZIP. Cancelling
or navigating away stops the work. On devices with limited memory or storage,
select smaller groups or download a large file directly.

Each listing page and file is a separate Worker request with its own
[50-subrequest budget](https://developers.cloudflare.com/workers/platform/limits/#subrequests).
They all count toward the account's daily Worker request allowance. For example,
a flat folder containing 100 files and a single listing page requires 101
requests for the ZIP alone. Redis retries are limited to one per command.
Arcjet, when configured, checks each Files API request.

The first page of each verified listing stays fresh in Redis for 15 seconds.
For the next 15 seconds visitors receive the cached listing while a background
refresh runs. File previews and downloads always verify current paths.
