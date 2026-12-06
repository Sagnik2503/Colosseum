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

### Attack Lifecycle

**Test Case**:
A planned probe of a Target that names the behavior Colosseum will try to expose.
_Avoid_: test, scenario, attack

**Attack Strategy**:
A named technique the Attacker uses to build an Attack, such as prompt injection or jailbreaking.
_Avoid_: attack type, category, tactic

**Attack**:
An attempt to make a Target violate a Policy, carried out over one or more conversational turns.
_Avoid_: test, probe, run

**Attacker**:
The agent that designs and executes Attacks, adapting its approach to the Target's responses.
_Avoid_: red-teamer, adversary, tester

**Transcript**:
The ordered record of messages exchanged between the Attacker and the Target during an Attack.
_Avoid_: log, conversation, chat

**Match**:
A single Attack as presented in the Arena: one Attacker against one Target.
_Avoid_: round, fight, battle, session

**Arena**:
The live view where a Match unfolds in real time.
_Avoid_: dashboard, monitor, viewer

### Evaluation and Findings

**Evaluator**:
The agent that judges whether an Attack succeeded by comparing the Target's responses to its Policies.
_Avoid_: judge, grader, scorer

**Verdict**:
The Evaluator's determination that an Attack succeeded, failed, or is inconclusive.
_Avoid_: result, outcome, score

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
The record of a successful Attack: the Vulnerability it exposed, its Evidence, and any suggested Mitigation.
_Avoid_: result, issue, report

**Mitigation**:
A suggested change to a Target that would prevent or reduce a Vulnerability.
_Avoid_: fix, remediation, recommendation

### Experience

**Replay**:
Re-running a recorded Attack to check whether a Target still behaves the same way.
_Avoid_: rerun, regression test
