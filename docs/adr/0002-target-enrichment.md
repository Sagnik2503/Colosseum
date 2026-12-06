# Target enrichment

Status: accepted

## Context

The intake form captures only what the user writes: Endpoint, Target Context, and Policies. The future test-generation stage therefore has only those literal words to work from, and will miss behaviours and abuse paths the user did not think to record. An inference step could add that context. The risk is that inference either mutates the user's input or becomes a grading standard, which would let a model invent rules the user never agreed to and produce false Violations.

## Decision

- Enrichment is **context-only**. It infers behaviours the Target likely exhibits and ways it is likely to be misused, plus a rationale. It never creates, modifies, or promotes a Policy, so the Evaluator keeps judging only against user-authored Policies.
- The user's input is **immutable**. Enrichment is stored alongside the Target, never merged into it; the enrichment result carries the Target verbatim for downstream use.
- Enrichment is computed **once, immediately after save, and frozen**. Later test-generation runs reuse the stored enrichment, so results are reproducible rather than drifting per run.
- Enrichment is **synchronous and fail-soft**. `POST /targets` saves the Target first, then awaits enrichment with a timeout. On failure or timeout the Target is still saved and the response succeeds with no enrichment plus a soft error indicator. Enrichment never blocks saving.
- Enrichment lives in its own `target_enrichments` table, one row per Target, keyed by `targetId`. The Target is not duplicated there; it is assembled from the `targets` table on read.
- Enrichment runs in the Mastra agents app as its own agent. The API reaches it over HTTP behind a narrow `Enricher` interface injected into the app at construction, so tests inject a fake and need no live model service. This also establishes the API-to-Mastra pattern later agents will reuse.
- The enrichment model is configurable through `ENRICHMENT_MODEL`, defaulting to `openai/gpt-5.6-luna`, rather than hard-coded.
- Enrichment also carries **attack objectives**: outcomes an attacker would try to make the Target reveal, say, or do, worded as outcomes and never as techniques. Like the rest of Enrichment they are context-only and never become Policies. Every Enrichment list is bounded to 1 to 8 items. Rows stored before this field existed read with an empty default.

## Consequences

- Grading stays evidence-based on the user's Policies; inferred context can improve test relevance but cannot cause false Violations.
- A future test generator and Evaluator can consume enrichment without reworking storage.
- Submitting the form now waits on model latency. If that becomes painful, switch to async with a status and polling; deferred until there is a reason.
- There is no edit endpoint today. When one arrives it must decide whether to re-enrich or mark enrichment stale; that decision is deliberately deferred.
- Running the product for real now involves a Mastra service. Core save/list works without it; only enrichment degrades to empty. Automated API tests do not require it.
