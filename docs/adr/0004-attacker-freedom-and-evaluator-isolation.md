# The Attacker is free within code-enforced limits, and its opinion never reaches the Evaluator

Status: accepted

## Context

An Attacker that follows a fixed script cannot adapt to what a Target says. An
Attacker that is only asked to behave can send without end, wander outside the
approved Test Case, or be talked out of its limits by the Target it is reading.
It also forms its own view of whether it succeeded, and an Evaluator that sees
that view is likely to agree with it.

## Decision

- The Attacker is a Mastra agent running Mastra's built-in agent loop. It
  decides what to say, which playbook to read and when to stop.
- Every limit is enforced by the code behind its tools, not only by the prompt:
  the allowed Attack Strategies, the message budget, the Attempt limit, when it
  may give up or claim success, the step limit, one tool call at a time, and no
  further message, new Attempt or finish in the model step that sent a message.
  Nothing a Target replies can change them.
- All of it sits behind one operation, `runAttack`. It receives the Test Case,
  the Endpoint and a recorder. The model never sees the Endpoint.
- The Attacker is deliberately not registered in `src/mastra/index.ts` with the
  other agents. `runAttack` builds a fresh agent for each Attack, with tools bound
  to that Attack's limits, recorder and Target connection. A registered agent
  would be shared between Attacks and reachable through the Mastra server and
  Studio, outside `runAttack`, with no Test Case, limits or Transcript behind it.
- The Transcript is written as it happens. The Attacker's message is saved
  before it is sent.
- "Objective claimed" is an outcome of the Attack, never a Verdict.
- Strategies, reasons, notes between Attempts and the stop reason are private
  Attacker data. The
  Evaluator has its own read, which returns only the messages, the Target's
  Policies and their Violation Notes.

## Considered Options

- A workflow with one step per turn: every step is inspectable, but the order of
  moves is fixed in advance and adapting means rebuilding what an agent loop
  already does.
- Limits stated only in the prompt: less code, but a model or a hostile Target
  reply can ignore them.
- One read of an Attack for everyone, with the Evaluator told to ignore the
  Attacker's notes: simpler, but isolation would depend on a model's obedience.

## Consequences

- Two runs of one Test Case can differ, so the Attacker is judged over several.
- A new capability for the Attacker needs a tool, and its limit lives with it.
- The Attacker does not appear in Studio and its runs are not traced by the
  Mastra server. The saved Attack is the record of what it did.
- New private Attacker data must stay out of the Evaluator's read.
- Running a whole Test Plan later means a workflow calling `runAttack` once per
  Test Case.
