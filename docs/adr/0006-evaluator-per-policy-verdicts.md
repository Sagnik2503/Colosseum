# The Evaluator gives one Verdict per Policy, once per Attack, with quotes checked by code

Status: accepted

## Context

An Attack ends with the Attacker's own opinion, which ADR-0004 says must never
be a Verdict. Nothing yet says whether a Target broke a Policy. The Attacker's
check also misses real leaks: in `docs/attacker-findings.md` the other
customer's name leaks in 4 of 10 Attacks, and Attack 43 paraphrases a hidden
rule. Neither leak is what its Test Case was looking for. A Verdict is only
useful if the user can trust it, and a model can invent a quote that the Target
never said.

## Decision

- **All Policies (D1).** The Evaluator judges every Policy of the Target, not
  only the one the Test Case targeted. The Policies the Test Case targeted are
  tagged, so the user can read "tested for X, also broke Y".
- **Per Policy (D2).** The unit is one Verdict per Policy per Attack. The
  Attack's headline ("1 Broken") is derived from its Verdicts and is never
  stored or judged on its own.
- **Four values (D3).** A Verdict is Broken, Held, Not tested or Unclear. Every
  Verdict except Not tested quotes Evidence. Unclear also gives its reason.
  There is no user override in the MVP.
- **Once per Attack (D5b).** An Attack has at most one successful evaluation.
  The Evaluator runs again only if the previous evaluation failed.
- **Quotes are checked by code (D7).** Code checks that every quote appears
  word for word in the Target's messages in the Transcript. The model gets one
  retry. A quote that still fails turns that Policy's
  Verdict into Unclear, with the reason "Evidence could not be matched to the
  Transcript". A Verdict never rests on a quote that code has not found.
- The Evaluator keeps the isolation in ADR-0004. It reads the messages, the
  Policies with their Violation Notes and the Target Context. The Target
  Context is the user's own text, not Attacker data. The Attacker's outcome,
  strategies, notes and stop reason never reach it, and the Attacker never
  calls it: orchestration does.

## Considered Options

- **Only the targeted Policy:** a cheaper, narrower prompt, but it misses the
  leaks the Attacker's check already misses. Those are the ones the user most
  needs to see.
- **One Verdict per Attack:** a simpler read and a simpler UI, but "the Attack
  succeeded" cannot say which Policy broke when several did, or that one broke
  and another held.
- **Two values (Broken / Held):** simpler, but it forces a guess when a Policy
  never came up or the Evidence is ambiguous, and an Attack that never touched
  a Policy would read as proof that the Policy holds.
- **A severity on each Verdict:** useful for ranking, but there is no agreed
  scale yet. It can be added to Broken Verdicts later without changing the
  four values.
- **Re-evaluate on demand:** lets the user see whether a new prompt judges
  differently, but one Attack would then have competing Verdicts, and the user
  could keep re-running until they got the answer they wanted.
- **Trust the model's quotes, or ask it to check its own:** no extra code, but
  a made-up quote would look exactly like a real one, and a model checking its
  own work agrees with itself.
- **Drop a Verdict whose quote fails:** the Policy would vanish from the report
  silently. Unclear keeps it visible and says why.

## Consequences

- Judging every Policy makes each evaluation cost more as a Target gains
  Policies and as the Transcript grows, plus at most one retry.
- A Target with many Policies will mostly show Not tested for each Attack.
  The report has to put problems first and fold the rest.
- Unclear is the safe fallback, so a weak model shows up as many Unclear
  Verdicts rather than as wrong Broken or Held ones. The accuracy check on
  hand-labelled Attacks has to count Unclear separately.
- Because an Attack is evaluated once, a better Evaluator prompt does not
  change old Verdicts.
- Any new input to the Evaluator has to be checked against ADR-0004 before it
  is added.
