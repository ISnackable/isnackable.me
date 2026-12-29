#!/usr/bin/env bash
set -euo pipefail

head_sha="$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq .object.sha)"
if [[ "$head_sha" != "$GITHUB_SHA" ]]; then
  echo "::error::This commit is no longer the tip of main. Use the current main run."
  exit 1
fi
