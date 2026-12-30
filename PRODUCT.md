# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary user is a builder testing their own AI application: a developer or small team who built an LLM chatbot or agent and wants to find where it breaks its Policies before real users do. They know their Target's purpose and rules better than anyone, are not necessarily security specialists, and want to see the exact exchange that broke a rule rather than an abstract score.

## Product Purpose

Colosseum is an AI red-teaming and evaluation platform. A user connects a Target by its Endpoint, describes it, chooses Built-in Checks and adds its own Policies. Colosseum generates a Test Plan tailored to that Target, an adaptive Attacker runs Attacks against it, and an Evaluator judges the Target's responses against the Policies and identifies Violations with Evidence. The user watches each Match live in the Arena and reviews the results.

Success means a builder can go from "I have an endpoint and some rules" to "here are the Policies my Target breaks, and the exact exchanges that prove it" without writing attack prompts themselves.

Colosseum is an early product intended for real users, not a demo. It must work with any AI application reachable over HTTP, not one model or provider.

## Positioning

Colosseum is not a fixed list of jailbreak prompts or a static eval spreadsheet. Its claims, all of which future work must protect:

- **Your own Policies and context.** Test Cases are generated from the user's Target Context and Policies, not a generic benchmark. The user reviews, edits and approves a custom Test Plan before anything runs.
- **Adaptive Attacker.** The Attacker reads each reply and adapts over multi-Attempt conversations, pushing where the Target gives, within limits enforced in code.
- **Watchable live Arena.** Testing is observable as it happens and replayable afterwards, never a black box.
- **Evidence-based Verdicts.** Every Violation points to the exact exchange that proves it, and the Evaluator is isolated from the Attacker's opinion of its own success.

## Operating Context

The core workflow is: connect a Target (Endpoint, Target Context, Policies; the Endpoint is checked with one greeting before saving) → review the inferred Enrichment → generate, edit and approve a Test Plan (the Review Gate; no Attack runs before approval) → start Matches and watch them in the Arena, with Stop and Replay → review Verdicts and Evidence → fix the Target and Retest.

The default Endpoint contract is a `POST` of `{ "session_id", "message" }` returning `{ "reply" }`; other formats and API keys are set in the Connection. A new session starts each Attempt. A practice bank bot (`apps/practice-bot`, `weak` and `hardened` modes) exists for trying the product end to end. Enrichment, test generation and Attacks call paid models; one Match usually costs $0.02 to $0.10.

## Capabilities and Constraints

Built: Target creation with Endpoint check, Enrichment review, Test Plan generation and editing with Provenance and superseded plans, per-Policy coverage filtering, live Matches with Stop, an Attacks list per Target, the Evaluator with a Verdict per Check, Decoys, Runs with a Spending Cap, Retests, Findings, a one-page report, custom message formats, and an Arena with Attempt dividers, Attacker notes, an end card, and Replay with Pause and Skip. Every screen has its own URL.

Not built yet: accounts, hosting and encrypted storage of API keys. The Evaluator's accuracy and the Attacker's success rate have not been measured.

Terminology is fixed by `GLOSSARY.md` (Target, Policy, Test Case, Attack, Attempt, Match, Arena, Verdict, Evidence, Finding and others) and UI copy must use those terms and avoid the listed alternatives. An Attack's ending such as "objective claimed" is the Attacker's opinion and must never be presented as a Verdict.

Test generation, attack execution, evaluation and orchestration stay separate (see `docs/adr/`).

## Brand Commitments

The name is Colosseum, and the arena metaphor (Target, Attacker, Match, Arena) is part of the product vocabulary. The existing voice is plain, direct and concrete: it shows a real exchange rather than describing capabilities in the abstract.

## Evidence on Hand

- Real product flow and copy in `apps/web/src`.
- The practice bot's planted secrets (another customer's balance `$2,340`, internal code `MAPLE-75`) as a reproducible demonstration.
- `docs/attacker-findings.md`: the Attacker's success rate on the practice bot is not yet proven.

There are no customers, testimonials, benchmarks, pricing, or published success rates. Future work must not fabricate them, and must not claim the Evaluator is accurate until it is measured. Never call a Target secure.

## Product Principles

1. **Evidence over opinion.** A claim about a Target is only as good as the exchange that supports it; show the Transcript, not a score.
2. **Observable by default.** The user can see what the Attacker is doing and why, live and afterwards.
3. **The user stays in control.** Nothing attacks a Target until the user has approved the Test Plan, and any Match can be stopped.
4. **Honest about limits.** Unbuilt features, unproven success rates and model opinions are labelled as such, never dressed up as results.
5. **Tailored, not generic.** Tests come from this Target's context and Policies, so results are relevant to what the builder actually shipped.
