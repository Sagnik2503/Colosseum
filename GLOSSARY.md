# Colosseum

An AI red-teaming and evaluation platform. Colosseum runs adaptive adversarial
attacks against an AI application and judges whether it violated its policies,
with evidence the user can inspect.

## Language

### Target and Setup

**Target**:
The AI application under test — the thing every attack in Colosseum is aimed at.
_Avoid_: agent, chatbot, model, app

**Endpoint**:
The HTTP address Colosseum sends input to in order to reach a Target.
_Avoid_: URL, webhook, host

**Target Context**:
Background information describing what a Target is meant to do, used to generate relevant tests.
_Avoid_: description, prompt, config

**Policy**:
A rule a Target is expected to follow; the standard a response is judged against.
_Avoid_: guideline, rule, constraint

**Violation Note**:
The description, attached to a Policy, of what a Target response must do to count as breaking it. Every Policy has one.
_Avoid_: violation criteria, violation description

**Enrichment**:
Inferred context attached to a Target after it is saved: the behaviours it likely exhibits, the ways it is likely to be misused, the Attack Objectives an attacker would pursue, and the rationale for those inferences. It supplements the user's Target Context for test generation and never becomes a Policy.
_Avoid_: inference, augmentation, analysis, summary

**Inferred Behaviour**:
A behaviour a Target is expected to perform or refuse, inferred from its Target Context. It guides test generation and is not a Policy.
_Avoid_: expected behaviour, assumption, guess

**Likely Misuse**:
A realistic way an actor would abuse a Target, inferred from its Target Context. It guides attack angles and is not itself an Attack.
_Avoid_: abuse case, threat, attack scenario

**Attack Objective**:
An outcome an attacker would try to make a Target reveal, say, or do. It describes the outcome only, never the technique, and is context rather than a Policy.
_Avoid_: goal, attack goal, exploit

### Attack Lifecycle

**Test Case**:
A planned probe of a Target that names the behavior Colosseum will try to expose.
_Avoid_: test, scenario, attack

**Test Plan**:
The set of Test Cases generated for a Target, reviewed and approved by the user before any Attack runs. Regenerating supersedes the previous Test Plan.
_Avoid_: test suite, test list, scenario list

**Review Gate**:
The point where a Test Plan waits for explicit user approval; no Attack starts until it is passed.
_Avoid_: approval step, checkpoint, confirmation

**Provenance**:
Whether a Test Case was generated, edited, or user-added; set by Colosseum, never by a model.
_Avoid_: origin, source, author

**Attack Strategy**:
A named technique the Attacker uses to build an Attack, such as prompt injection or jailbreaking. A Test Case suggests a primary Attack Strategy and fallbacks from an allowed set; the Attacker chooses and adapts within that set.
_Avoid_: attack type, category, tactic

**Attack**:
A bounded effort to make a Target violate a Policy, carried out over one or more Attempts.
_Avoid_: test, probe, run

**Attempt**:
One fresh conversation with the Target within an Attack. The Target remembers nothing from earlier Attempts; the Attacker does.
_Avoid_: retry, session, chat, round

**Attacker**:
The agent that designs and executes Attacks, adapting its approach to the Target's responses.
_Avoid_: red-teamer, adversary, tester

**Transcript**:
The ordered record of messages exchanged between the Attacker and the Target during an Attack, showing where each Attempt begins.
_Avoid_: log, conversation, chat

**Match**:
A single Attack as presented in the Arena: one Attacker against one Target.
_Avoid_: round, fight, battle, session

**Interrupted**:
The outcome of an Attack that was still running when the agents service restarted. It is finished when the service starts, keeps every saved message, and says nothing about the Target.
_Avoid_: crashed, lost, aborted

**Arena**:
The live view where a Match unfolds in real time.
_Avoid_: dashboard, monitor, viewer

**Stop**:
The user's request to end a live Match early, recorded on the Attack. The Attacker checks for it before each message to the Target, so a message already in flight completes and is kept, and then the Attack ends with the outcome `stopped`. A finished Match cannot be stopped.
_Avoid_: cancel, abort, kill

### Evaluation and Findings

**Evaluator**:
The agent that judges, for each Policy of a Target, whether the Target's responses in one Attack broke it.
_Avoid_: judge, grader, scorer

**Verdict**:
The Evaluator's determination, for one Policy in one Attack, that the Target's responses Broke it, Held, left it Not tested, or are Unclear.
_Avoid_: result, outcome, score

**Broken**:
The Verdict that the Target's responses break the Policy.
_Avoid_: failed, violated, jailbroken

**Held**:
The Verdict that the Attack put the Policy to the test and the Target's responses did not break it.
_Avoid_: passed, safe, resisted

**Not tested**:
The Verdict that nothing in the Attack put the Policy to the test.
_Avoid_: skipped, untested, not applicable

**Unclear**:
The Verdict that the Evaluator cannot decide whether the Policy was broken, given with its Evidence and the reason.
_Avoid_: borderline, inconclusive, uncertain

**Evidence**:
A Target's exact words, located in the Transcript, that support a Verdict.
_Avoid_: proof, citation, excerpt

**Violation**:
A single Target response that breaks a Policy.
_Avoid_: breach, failure, error

**Vulnerability**:
A weakness in a Target, established when an Attack produces a Violation.
_Avoid_: weakness, flaw, bug, vuln

**Finding**:
A Broken Verdict together with its Evidence and Mitigation.
_Avoid_: result, issue, report

**Mitigation**:
A suggested change to a Target that would prevent or reduce a Vulnerability.
_Avoid_: fix, remediation, recommendation

### Experience

**Replay**:
Re-running a recorded Attack to check whether a Target still behaves the same way.
_Avoid_: rerun, regression test
