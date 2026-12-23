#!/usr/bin/env bash
set -euo pipefail

commit="repos/$GITHUB_REPOSITORY/commits/$1"
checagens=$(gh api "$commit/check-runs?check_name=ci-ok" \
  --jq '[.check_runs[] | select(.conclusion == "success")] | length')
estados=$(gh api "$commit/statuses" --jq '[.[] | select(.context == "ci-ok" and .state == "success")] | length')

if [ $((checagens + estados)) -eq 0 ]; then
  echo "O commit $1 não passou pelo ci-ok." >&2
  exit 1
fi
