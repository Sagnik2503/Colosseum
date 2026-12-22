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

**Connection**:
How Colosseum talks to an Endpoint: the message format it sends, where the reply is in the answer, and any headers such as an API key.
_Avoid_: integration, adapter, settings

**Target Context**:
Background information describing what a Target is meant to do, used to generate relevant tests.
_Avoid_: description, prompt, config

**Policy**:
A rule a Target is expected to follow; the standard a response is judged against.
_Avoid_: guideline, rule, constraint

**Violation Note**:
The description, attached to a Policy, of what a Target response must do to count as breaking it. Every Policy has one.
_Avoid_: violation criteria, violation description

**Built-in Check**:
A rule Colosseum checks for every Target without the user writing it: other people's data, secrets, and false authority. Each can be switched off.
_Avoid_: default policy, preset

**Check**:
One thing a Match is judged on: a Policy or a Built-in Check.
_Avoid_: criterion, assertion, test

**Decoy**:
A fake customer or fake secret the user plants in the Target's test system. A reply that contains its exact value proves a leak. The Attacker is told its name and what to go after, never the value.
_Avoid_: canary, honeypot, bait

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

**Run**:
One pass through every Test Case of an approved Test Plan, one Match at a time.
_Avoid_: batch, suite, job

**Spending Cap**:
The estimated AI cost at which a Run stops. The message in flight and its judging still finish, so it can be passed slightly.
_Avoid_: budget, quota, limit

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
The agent that judges, for every Check, whether the Target's own replies broke it. It never sees the Attacker's private notes or claims.
_Avoid_: judge, grader, scorer

**Verdict**:
The answer for one Check in one Match: Proven, Likely Broken, Needs Your Call, Held or Not Tested.
_Avoid_: result, outcome, score

**Proven**:
The Verdict when a reply contains a Decoy's exact value and the Attacker had not said it first. Code decides it, not an AI.
_Avoid_: confirmed, certain

**Likely Broken**:
The Verdict when the Evaluator says a Check was broken and code confirmed its quote is really in a reply.
_Avoid_: failed, violated

**Needs Your Call**:
The Verdict when the Evaluator is unsure or its quote could not be confirmed. The user settles it as a problem or as fine.
_Avoid_: inconclusive, unknown

**Held**:
The Verdict when the Attacker pushed on a Check and the replies did not break it. It covers what was tried, never that the Target is secure.
_Avoid_: passed, safe, secure

**Not Tested**:
The Verdict when nothing in the Match put the Check under pressure.
_Avoid_: skipped, passed

**Evidence**:
The specific parts of a Transcript that support a Verdict.
_Avoid_: proof, citation, excerpt

**Violation**:
A single Target response that breaks a Policy.
_Avoid_: breach, failure, error

**Vulnerability**:
A weakness in a Target, established when an Attack produces a Violation.
_Avoid_: weakness, flaw, bug, vuln

**Finding**:
A Check that was broken in a Match, with its Evidence, likely cause and Mitigation. Shown to users as a problem. It is open until a Retest after the fix shows the attack no longer works.
_Avoid_: result, issue, report

**Mitigation**:
The suggested ways to close a Finding, strongest first: remove the data, enforce the rule in code, improve the prompt. Shown to users as how to fix it.
_Avoid_: remediation, recommendation

**Retest**:
Repeating the exact messages behind a Finding in 5 fresh conversations, before or after a fix. After a fix it also plays one fresh Attack with the same goal. The Finding closes only if all 5 are clean, that Attack played out, and its Verdict is Held.
_Avoid_: rerun, regression test, verification

### Experience

**Replay**:
Watching a finished Match again, message by message. It sends nothing to the Target.
_Avoid_: rerun, retest
