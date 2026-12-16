# Legal page language

The `set-legal-language` migration uses Sanity's `setIfMissing` to assign
`en` to legal documents with a missing language. It includes drafts, skips
release versions and never publishes a draft. Run this once with an authorized
Sanity CLI account. The Worker viewer token is read-only.

1. Check the project's `packages/cms/.env` settings and back up the dataset.
   In Vision, select the raw perspective and inspect the affected documents.

   ```groq
   *[_type == "legalPage" && !defined(language) && !(_id in path("versions.**"))]{
     _id, title, "slug": slug.current
   }
   ```

2. Confirm the results are the English legal page and, if present, its draft.
   Check that no other English policy already owns its slug. Stop if you see
   other pages or another language. From the repository root, preview the patches.

   ```sh
   pnpm --filter @repo/cms exec sanity migrations run set-legal-language --dataset production --dry-run
   ```

3. After reviewing the IDs and approving the changes, apply the migration.

   ```sh
   pnpm --filter @repo/cms exec sanity migrations run set-legal-language --dataset production --no-dry-run
   ```

4. Repeat the query and dry run. Both should be empty. Verify the English link,
   translated links, sitemap and Studio Presentation. Then remove the remaining
   missing-language defaults in the legal queries, sitemap, Studio structure,
   Presentation resolver and slug conflict check. Keep the footer’s intentional
   link to English when no translated document exists.
