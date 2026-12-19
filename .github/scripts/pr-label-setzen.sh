#!/usr/bin/env bash
# Setzt das Status-Label `claude-pr-erstellt` am Issue, wenn ein offener Pull Request
# zu diesem Issue existiert (Issue #88). Erkannt wird er am Branch-Namen
# `issue-<nr>-…` (docs/architecture/code-conventions.md, Abschnitt Git).
# Hat Claude stattdessen im Issue nachgefragt, gibt es keinen Pull Request und kein Label.
set -euo pipefail

: "${GH_TOKEN:?}" "${REPO:?}" "${NUM:?}"

PR=$(gh api "repos/${REPO}/pulls?state=open&per_page=100" \
  --jq "[.[] | select(.head.ref | startswith(\"issue-${NUM}-\"))][0].number // empty")

if [ -n "${PR}" ]; then
  gh issue edit "${NUM}" --repo "${REPO}" --add-label claude-pr-erstellt
  echo "Pull Request #${PR} zu Issue #${NUM} gefunden, Label claude-pr-erstellt gesetzt."
else
  echo "Kein offener Pull Request zu Issue #${NUM} gefunden, kein Label gesetzt."
fi
