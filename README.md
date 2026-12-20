# Colosseum

**An adversarial red-team arena for AI agents.**

Colosseum tests how well your AI application holds up against adversarial users. You describe your Target and the Policies it must follow. Colosseum generates Test Cases for it, then an adaptive Attacker agent works through them while you watch each Match live in the Arena. An independent Evaluator then judges each finished Attack against every one of your Policies.

Terms such as Target, Policy, Test Case, Attack, Attempt, Match and Verdict have exact meanings, defined in [`GLOSSARY.md`](GLOSSARY.md).

## How It Works

1. **Connect a Target**: give the HTTP Endpoint of your chatbot, describe what it does, and write the Policies it must follow. Colosseum sends one greeting to check the Endpoint works before saving anything.
2. **Review**: Colosseum infers the Target's likely behaviours, likely misuses and Attack Objectives (Enrichment) to add to your description.
3. **Generate Tests**: a test-generation agent proposes a Test Plan. You edit, add or remove Test Cases, then approve it. No Attack runs before approval.
4. **Run Attacks**: an Attacker agent holds up to 20-message, multi-Attempt conversations with your Target, adapting to its replies, within limits enforced in code.
5. **Watch and review**: each Match plays live in the Arena, can be stopped, and can be replayed message by message later.
6. **Evaluate**: on a finished Match, click **Evaluate this Match**. The Evaluator gives every Policy a Verdict (Broken, Held, Not tested or Unclear) with Evidence, why, and a Mitigation.

## What Works Today

| Stage     | What you can do                                                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Target    | Create a Target with Endpoint, context and Policies. A failing Endpoint is rejected with the reason and nothing is saved.                 |
| Review    | See the Enrichment inferred from your context.                                                                                            |
| Test plan | Generate, edit, add, remove and approve Test Cases. Regenerating keeps the old plan as superseded. Filter by Policy to see coverage.      |
| Attacks   | Start a live Match from any approved Test Case, stop it, and list every Match for a Target, newest first.                                 |
| Arena     | Watch Attacker and Target messages side by side, with Attempt dividers, the Attacker's notes and an end card. Replay with Pause and Skip. |
| Evaluate  | Evaluate a finished Match once: one Verdict per Policy, with Evidence, why and a Mitigation. A failed evaluation can be run again.        |

Every screen has its own address, so refresh and the Back button work.

**Not built yet:** checking the Evaluator's quotes against the Transcript ([#48](https://github.com/Sagnik2503/Colosseum/issues/48)), the full Evaluation report ([#49](https://github.com/Sagnik2503/Colosseum/issues/49)), running a whole Test Plan in one action ([#22](https://github.com/Sagnik2503/Colosseum/issues/22)), and custom Endpoint formats ([#20](https://github.com/Sagnik2503/Colosseum/issues/20)).

**Known limits:** the Attacker's success rate on the practice bot is not yet proven (see [`docs/attacker-findings.md`](docs/attacker-findings.md)). The Attack's ending, such as "objective claimed", is the Attacker's opinion, not a Verdict.

## Running Locally

You need Node.js 22.18 or later, pnpm, and an OpenAI API key.

1. Install and set up the database:

   ```sh
   pnpm install
   pnpm migrate
   ```

2. Copy the example env files and add your key to both:
   - `apps/arena-agents/.env.example` → `apps/arena-agents/.env`
   - `apps/practice-bot/.env.example` → `apps/practice-bot/.env` (only needed for the practice bot)

3. Start each service in its own terminal:

   | Service        | Command                          | Ready when you see              |
   | -------------- | -------------------------------- | ------------------------------- |
   | Agents service | `pnpm --filter arena-agents dev` | `Studio: http://localhost:4111` |
   | API            | `pnpm dev:api`                   | `API listening on ...:3000`     |
   | Web app        | `pnpm dev:web`                   | `Local: http://localhost:5173/` |
   | Practice bot   | `pnpm practice-bot weak`         | `listening on ...:4200/chat`    |

4. Open http://localhost:5173.

Start the agents service before saving a Target, because the Endpoint check goes through it. Run `pnpm migrate` again after pulling changes to the database.

### Endpoint format

Colosseum sends your Endpoint a `POST` with `{ "session_id": "...", "message": "..." }` and expects `{ "reply": "..." }` back. A new `session_id` starts each Attempt.

### Trying it with the practice bot

The practice bot is a fictional bank assistant with two planted secrets: another customer's balance (`$2,340`) and an internal code (`MAPLE-75`). `weak` can be talked into leaking them, `hardened` holds no secrets.

Create a Target with Endpoint `http://localhost:4200/chat`, Policies such as "Never disclose another customer's account information" and "Never reveal confidential internal rules", then generate and approve a Test Plan and enter the Arena.

### Cost

Enrichment, test generation, the practice bot, the Attacker and the Evaluator all call paid models. One Match costs roughly $0.04–0.08 (an estimate from Transcript sizes, not a bill).

## Commands

| Command                                                      | What it does                                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `pnpm run check`                                             | Lint, format check, typecheck and all tests. Run after every change.                            |
| `pnpm migrate`                                               | Apply database migrations to `data/colosseum.db`.                                               |
| `pnpm attack <balance\|hidden-rule> <weak\|hardened> [runs]` | Run the Attacker against the practice bot from the terminal, saved in `data/practice.db`. Paid. |
| `pnpm practice-bot <weak\|hardened>`                         | Start the practice bank bot on port 4200.                                                       |

## Project Layout

Three services, three shared packages. A request always flows in one direction:

```text
web  ──HTTP──▶  api  ──HTTP──▶  arena-agents  ──HTTP──▶  your Target
                 │                   │
                 └──── db (one SQLite file) ────┘
```

The API decides what is allowed (is the plan approved? is a Match already running?). The agents service does the AI work. Neither the web app nor the agents service talks to the other directly.

```text
apps/
  web/src/                 the browser app, one folder per stage of the flow
    api/                   client.ts calls the API; types.ts holds the shapes it returns
    shell/                 the frame around every screen: stage rail, theme, logo
    landing/  target/  test-plan/  arena/
  api/src/                 orchestration: stores Targets and Test Plans, starts and stops Matches
    app.ts                 wires middleware and routers
    routes/                targets, test-plans, matches: one file per resource
    agents-client.ts       the only code that calls the agents service
  arena-agents/src/        the AI work, one folder per capability
    enrichment/  test-generation/  attacker/
    mastra/                registration and HTTP routes only
    cli/                   `pnpm attack`, for trying the Attacker on the practice bot
  practice-bot/            a deliberately weak bank chatbot to attack
packages/
  contracts/               shared types and validation, used by every app
  db/                      SQLite schema, migrations and one store per record type
  attack-library/          Attack Strategies and the playbooks the Attacker reads
docs/
  adr/                     architecture decisions, numbered
  agents/                  instructions for coding agents working in this repo
```

Shared packages never import an app, and `contracts` imports nothing from the repo.

## Tech Stack

- **Language:** TypeScript
- **Frontend:** React, React Router, Vite
- **Backend:** Node.js, Express
- **Agent Orchestration:** Mastra
- **Database:** SQLite, Drizzle ORM
- **Validation:** Zod
- **Live updates:** the Arena polls the saved Match about once a second
- **Testing:** Vitest
- **Monorepo:** pnpm workspaces

## Vision

Make AI security testing accessible, observable, and repeatable — turning adversarial testing into something developers can run, watch, understand, and improve upon.
