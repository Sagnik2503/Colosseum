# Test plans keep a frozen original and an editable working copy

Status: accepted

## Context

A test-generation agent proposes Test Cases, and the user must be able to correct, add and delete them before approving. If edits overwrite the model output, nobody can later see what Colosseum proposed versus what the user changed, and regenerating loses history.

## Decision

- Each generation attempt is one `test_plans` row holding a **frozen snapshot** of the generated Test Cases. It is never modified.
- The user edits a separate **working copy** in `test_cases`, written immediately on every change. Deleting a generated case leaves it in the snapshot.
- Provenance (generated, edited, user-added) is set by code, never by the model.
- Regenerating marks the current plan superseded and creates a new one; nothing is deleted.
- Policy references are ids, never copied rule text, so Policies stay user-authored (ADR 0002).
- Generation and the review gate run as a Mastra workflow that suspends awaiting approval. Suspended run state lives in Mastra storage, and the plan stores only the run id.

## Considered Options

- Edit the generated rows in place: simpler, but loses the model's original and any record of what the user changed.
- Versioned rows per edit: full history, but more machinery than the MVP needs.

## Consequences

- Plans are stored twice (snapshot and working copy); the snapshot is the audit trail.
- Abandoned suspended runs are not cleaned up yet.
