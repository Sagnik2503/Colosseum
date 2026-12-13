# arena-agents

The AI agents behind Colosseum. Terms such as Target, Attack and Attempt are defined in [GLOSSARY.md](../../GLOSSARY.md).

| Folder                | What it does                                                        |
| --------------------- | ------------------------------------------------------------------- |
| `src/enrichment`      | The Enrichment agent: infers context for a newly saved Target       |
| `src/test-generation` | The test-generation agent and the Test Plan workflow with its gate  |
| `src/attacker`        | The Attacker: runs one Test Case against one Target                 |
| `src/mastra`          | Wiring only: registers the agents and workflow, and the HTTP routes |
| `src/cli`             | The `pnpm attack` command: tries the Attacker on the practice bot   |

Each capability folder knows nothing about HTTP. A route in `src/mastra/routes` reads the request, calls one capability, and writes the reply.

## How an Attack works

Everything starts at `runAttack` in `src/attacker/run-attack.ts`. Callers need nothing else.

```text
runAttack                 starts the Attack, saves how it ended
  runAttackerAgent        the model decides the next move and calls a tool
    AttackSession         allows or rejects the move, and saves it
      connectToTarget     sends the message to the Target and reads the reply
```

| File                   | Read it to learn                                             |
| ---------------------- | ------------------------------------------------------------ |
| `limits.ts`            | How many messages, Attempts and model steps are allowed      |
| `attacker-prompt.ts`   | What the model is told                                       |
| `attacker-agent.ts`    | Which tools the model has, and how its loop runs             |
| `attack-session.ts`    | The rules for each move, whatever the model wants            |
| `evidence.ts`          | When a quote counts as support for a claim                   |
| `target-connection.ts` | How a message reaches the Target, and what counts as failure |

A claim by the Attacker is not a Verdict. [ADR 0004](../../docs/adr/0004-attacker-freedom-and-evaluator-isolation.md) explains why, and [the findings](../../docs/attacker-findings.md) record how well the Attacker performs.

## Commands

Run these from the repository root. Copy `.env.example` to `.env` in this folder and set `OPENAI_API_KEY` first.

```shell
pnpm migrate:practice
pnpm attack balance weak
pnpm --filter arena-agents dev
```

`pnpm attack` calls paid models. Run it with no arguments to see its options for free.
