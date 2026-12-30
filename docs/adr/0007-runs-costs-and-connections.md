# Runs live in the agents service, costs are estimated, and Connections are data

Status: accepted

## Context

Users need to run a whole Test Plan unattended without a surprise bill, against
chatbots that do not speak Colosseum's own message format.

## Decision

- The agents service plays a Run one Match at a time, and the API only decides
  whether it may start. This follows ADR-0005. A Run ends early on Stop, at the
  Spending Cap, when the Target cannot be reached, or after two Attacker
  failures in a row.
- Cost is estimated from the tokens each model call reports and a price table.
  `MODEL_PRICES` overrides it. A model without a price is counted at a high
  price, so the cap errs towards stopping early.
- A Connection is a JSON template with placeholders, a path to the reply, and
  headers. There is no code to write per chatbot.
- Header values are never returned by the API. Saved headers are reused only
  for the same server, so changing the Endpoint cannot send a key elsewhere.

## Considered Options

- Matches in parallel: faster, but harder to watch, stop and cap, and it can
  overload a test chatbot.
- Adapters in code for each provider: more flexible, but every new chatbot
  would need a release.

## Consequences

- The cap can be passed by the message in flight and its judging. The Target's
  own AI cost is not included.
- Streamed replies are not supported.
- Header values are stored unencrypted in the local database. Hosting
  Colosseum for others needs encryption first.
