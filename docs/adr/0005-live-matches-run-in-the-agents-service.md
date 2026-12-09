# Live Matches run in the agents service and the web app polls the saved Attack

Status: accepted

## Context

Attacks only ran from a developer command in the terminal. The Arena needs
Attacks that start from the web app, keep running when the tab is closed, and
show their Transcript as it happens. The Transcript is already written message
by message (ADR-0004), so the question is who runs the Attack, where it is
saved, and how the browser finds out.

## Decision

- The API orchestrates and the agents service executes, as with test
  generation. The web app asks the API to start a Match for one Test Case. The
  API refuses unless the Test Case belongs to the Target's current, approved
  Test Plan, then asks the agents service to start the Attack, sending the Test
  Case and the Endpoint.
- The agents service starts `runAttack` in the background and answers at once
  with the Attack id. The Attack outlives the request that started it, and the
  browser tab.
- The agents service opens the same SQLite database as the API for live Matches
  (`DATABASE_PATH`). The terminal attack command keeps its separate practice
  database.
- The browser polls the Match read about once a second while the Match has no
  outcome and stops when it ends. There is no streaming and no second delivery
  path: the saved Attack is the only source, whether the Match is live or
  finished.
- Planned, not part of this decision's first delivery: Stop is a request
  recorded on the Attack and checked by code before each message to the Target
  (new outcome `stopped`). When the agents service starts, every Attack with no
  end is finished as `interrupted`. This assumes one agents service per
  database.

## Considered Options

- The API runs the Attacker itself: fewer moving parts, but it breaks the
  separation between orchestration and attack execution and pulls the model
  and Mastra into the API.
- Streaming updates (server-sent events or WebSockets): lower latency, but a
  second delivery path next to the saved Transcript, and reconnect and replay
  logic for little gain at one-second freshness.
- A separate database for live Matches with copying into the API's: avoids
  sharing a file, but the Arena would need two sources of truth.

## Consequences

- Two processes write to one SQLite file. This is acceptable for local use with
  one agents service.
- Until Interrupted exists, a Match whose agents service died stays "live"
  with no outcome.
- A started Match cannot be cancelled until Stop exists, and can use its full
  message budget against the user's chatbot.
- The Arena has one screen for live and finished Matches.
