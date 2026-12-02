# 0004. PRs #60 and #61 keep their branch names

- Status: accepted
- Date: 2026-12-03

## Context

The revised brief names the branches `fix/client-module-boundary` and `fix/google-account-picker`.
PRs #60 (`fix/landing-500`) and #61 (`fix/google-account-chooser`) were already open with review
history.

## Decision

Keep the existing branches and PRs. Update their titles and descriptions to the revised scope.
GitHub cannot rename the head branch of an open PR. Renaming would mean closing it, opening a new
one, and losing the review thread and CI history.

## Consequences

Branch names differ from the brief. The PR titles and this ADR record the mapping:
PR 1 is #60 (`fix/landing-500`); PR 2 is #61 (`fix/google-account-chooser`).
