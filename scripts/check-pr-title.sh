#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Check a pull request title. Pull requests are squash-merged: the title
# becomes the header of the commit on main, and semantic-release
# reads that header to decide the release (angular preset).
#
# Usage: check-pr-title.sh <title>
#
# Rules:
#   - type(scope): Description.
#   - type: a conventional type (list below), or revert;
#   - scope: optional, lowercase (deps, docs, radio…);
#   - no "!" after the type: the angular preset does not read it, so the
#     commit would silently produce no release;
#   - description: starts with an uppercase letter, ends with a period;
#   - one line of at most 100 characters.
#
# Exception: when PR_AUTHOR is dependabot[bot] (set by pr-title.yml from the
# pull request author, which cannot be impersonated), a one-line
# "chore(deps): ..." title is valid as Dependabot writes it (lowercase, no
# final period, any length): chore never releases. Any
# other Dependabot title, and every other author, follow the rules above.
#
# Exit codes: 0 valid title, 1 invalid title (::error:: says why), 2 bad call.
set -euo pipefail

[ "$#" -eq 1 ] || { echo "Usage: check-pr-title.sh <title>" >&2; exit 2; }
title=$1
max=100
types='build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test'
example='feat(radio): Add the radio board.'

fail() {
  echo "::error::Invalid pull request title « $title »: $1 Expected form: « $example »"
  exit 1
}

case "$title" in
  *$'\n'* | *$'\r'*) fail "it must hold on one line." ;;
esac
if [ "${PR_AUTHOR:-}" = "dependabot[bot]" ] && [[ "$title" == 'chore(deps): '[![:space:]]* ]]; then
  echo "Valid Dependabot pull request title (chore, no release): « $title »."
  exit 0
fi
[ "${#title}" -le "$max" ] || fail "${#title} characters, at most $max."
header_re="^($types)(\([a-z0-9][a-z0-9._/-]*\))?(!?): (.*)$"
[[ "$title" =~ $header_re ]] ||
  fail "it must start with « type: » or « type(scope): », type among ${types//|/, }, scope in lowercase."
[ -z "${BASH_REMATCH[3]}" ] ||
  fail "no « ! » after the type: the release tooling does not read it."
description=${BASH_REMATCH[4]}
[[ "$description" =~ ^[A-Z] ]] || fail "the description must start with an uppercase letter."
[[ "$description" == *. ]] || fail "the description must end with a period."
[[ "$description" =~ [[:space:]]\.$ ]] && fail "no space before the final period."
echo "Valid pull request title: « $title »."
