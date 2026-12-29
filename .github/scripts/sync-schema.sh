#!/usr/bin/env bash
# Run from the repository root on the schema runner after sanity manifest extract.
set -euo pipefail
: "${SANITY_AUTH_TOKEN:?Set SANITY_AUTH_TOKEN in sanity-production}"
: "${PUBLIC_SANITY_PROJECT_ID:?Missing project ID}"
: "${PUBLIC_SANITY_DATASET:?Missing Sanity dataset}"
dir="${RUNNER_TEMP:?}/manifest"

fail() {
  echo "::error::$1" >&2
  exit 1
}

# Compare the schema Sanity stores. The manifest timestamp and Studio tools
# change independently, and TypeGen's schema.json is a different format.
file="$(jq -ser --arg project "$PUBLIC_SANITY_PROJECT_ID" --arg dataset "$PUBLIC_SANITY_DATASET" '
  select(length == 1) | .[0].workspaces | select(length == 1) | .[0] |
  select(.name == "default" and .dataset == $dataset and .projectId == $project) |
  .schema | select(test("^[a-zA-Z0-9_-]+[.]create-schema[.]json$"))
' "$dir/create-manifest.json")" || fail "Expected one default Studio workspace for the configured project and dataset."

normalize_schema() {
  jq -seS 'select(length == 1) | .[0] |
    select(type == "array" and length > 0) |
    select(all(.[]; (.name | type) == "string" and (.type | type) == "string"))'
}

normalize_schema < "$dir/$file" > "$dir/expected.json" || fail "Invalid local Studio schema."

read_deployed_schema() {
  pnpm --filter @repo/cms exec sanity schemas list --id _.schemas.default --json |
    jq -se 'select(length == 1) | .[0] |
      select(._id == "_.schemas.default" and .workspace.name == "default") | .schema | fromjson' |
    normalize_schema > "$dir/deployed.json" || fail "Could not read a valid _.schemas.default from Sanity."
}

# Stop on a failed read. A missing schema in this existing project needs review.
read_deployed_schema
if cmp -s "$dir/expected.json" "$dir/deployed.json"; then
  echo "Sanity schema unchanged. No write." | tee -a "$GITHUB_STEP_SUMMARY"
  exit 0
elif [[ $? != 1 ]]; then
  # Only exit status 1 means the schemas differ.
  fail "Could not compare the local and deployed schemas."
fi

pnpm --filter @repo/cms run deploy:schema
read_deployed_schema
cmp -s "$dir/expected.json" "$dir/deployed.json" || fail "Stored schema still differs after deployment. Worker blocked."
echo "Sanity schema deployed and verified." | tee -a "$GITHUB_STEP_SUMMARY"
