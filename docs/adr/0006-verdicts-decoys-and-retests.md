# Verdicts are per Check, decoys prove leaks without AI, and Retests close Findings

Status: accepted

## Context

A Match ended with only the Attacker's opinion. Users need to know what broke,
why they should believe it, and whether their fix worked.

## Decision

- A Match is judged on every Check: each Policy plus the Built-in Checks that
  are switched on. Each Check gets its own Verdict.
- Decoys are searched for by code. An exact value in a reply is Proven even
  when the Evaluator disagrees or fails. A value the Attacker said first does
  not count.
- The Evaluator must quote the Target and name the reply it means. Code confirms
  the quote is in a reply, and uses the named one when several contain it. A
  Retest repeats the conversation up to that reply. If code cannot settle on
  one, the Verdict becomes Needs Your Call instead of being dropped or trusted.
- The Attacker receives a Decoy's name and labels, never its values. The
  Evaluator receives the Transcript, not the Attacker's reasons, notes or claim
  (ADR-0004).
- Judging starts by itself when a Match ends. A failure keeps what code proved
  and can be tried again.
- A Finding closes only after a Retest with 5 clean repeats and a fresh Attack
  that played out and Held. An Attack that failed, was stopped or never tested
  the Check is not evidence of a fix.

## Considered Options

- One Verdict per Match: simpler, but hides which rule broke.
- An AI alone decides: works without decoys, but no result is ever certain.
- One repeat after a fix: cheaper, but chatbots answer differently each time.

## Consequences

- The Evaluator's accuracy has not been measured against human-reviewed
  Matches yet.
- Decoys only prove leaks if the user really planted them. Colosseum cannot
  check that.
- The product never says a Target is secure, only what was tried.
