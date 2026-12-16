# OneDrive sharing

The portfolio works without a OneDrive connection. The Files page at
`/files` shows a setup message until the owner connects a drive. Astro serves
the page, previews and downloads through the same Cloudflare Worker as the
portfolio. No separate Files deployment is needed.

`@repo/files` owns `ui/` for browsing and lazy file viewers, `contracts/` for
paths, formats, limits and error types, and `server/` for the OneDrive and
Upstash clients, access checks, archive generation and security headers.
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
and a nested ZIP. Test representative archives on Workers Paid. The Free plan's
[50 subrequests](https://developers.cloudflare.com/workers/platform/limits/#subrequests)
are insufficient for large folders.

ZIPs allow up to 800 items including folders, 500 MB of file content and
200 selected paths. Before streaming, the Worker budgets up to 9,000 of the
10,000 default Paid subrequests. Each selected path or folder page reserves
three Graph requests including retries. Each file reserves ten requests for
path verification, a possible download URL lookup and up to four content
requests. The remaining allowance covers Redis, token renewals and Arcjet.
Unusually fragmented listings can exceed the budget even below 800 items.
The Worker returns HTTP 413 before sending ZIP headers in that case.

The first page of each verified listing stays fresh in Redis for 15 seconds.
For the next 15 seconds visitors receive the cached listing while a background
refresh runs. File previews, downloads and archives always verify current paths.
