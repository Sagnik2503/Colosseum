# Colosseum

**An adversarial red-team arena for AI agents.**

Colosseum tests how well your AI application holds up against adversarial users. You describe your Target and the Policies it must follow. Colosseum generates Test Cases for it, then an adaptive Attacker agent works through them while you watch each Match live in the Arena. Every Match is judged with quotes from the conversation, and a Retest shows whether your fix worked.

Terms such as Target, Policy, Test Case, Attack, Attempt, Match and Verdict have exact meanings, defined in [`GLOSSARY.md`](GLOSSARY.md).

## How It Works

1. **Connect a Target**: give the HTTP Endpoint of your chatbot, describe what it does, choose the Built-in Checks and add your own Policies. Colosseum sends one greeting to check the Endpoint works before saving anything.
2. **Review**: Colosseum infers the Target's likely behaviours, likely misuses and Attack Objectives (Enrichment) to add to your description. Plant a Decoy, a fake customer, so a leak can be proven.
3. **Generate Tests**: a test-generation agent proposes a Test Plan. You edit, add or remove Test Cases, then approve it. No Attack runs before approval.
4. **Run Attacks**: run the whole Test Plan under a Spending Cap, or one Test Case. An Attacker agent holds up to 20-message, multi-Attempt conversations with your Target, adapting to its replies, within limits enforced in code.
5. **Watch and review**: each Match plays live in the Arena, can be stopped, and can be replayed message by message later.
6. **Read the result**: each Check gets a Verdict, with the Target's exact words, the likely cause and how to fix it.
7. **Prove the fix**: a Retest repeats the same attack 5 times and plays a fresh Attack. A one-page report shows what was tested, found and fixed.

Colosseum never says a chatbot is secure. It says what was tried, what worked and what no longer works.

## What Works Today

| Stage     | What you can do                                                                                                                                |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Target    | Create a Target with Endpoint, message format, API key, context, Built-in Checks and Policies. A failing Endpoint is rejected with the reason. |
| Review    | See the Enrichment, plant Decoys, and change the Connection later.                                                                             |
| Test plan | Generate, edit, add, remove and approve Test Cases. See a cost estimate, set a Spending Cap and run the whole plan.                            |
| Attacks   | Follow or stop a Run, start a single Match, and see every Match with its Verdicts.                                                             |
| Arena     | Watch a Match live, replay it, jump to the Evidence, settle what needs your call, and Retest a fix.                                            |
| Findings  | See every Check across all Matches, and print a one-page report.                                                                               |

Every screen has its own address, so refresh and the Back button work.

**Not built yet:** user accounts, hosting and encrypted API keys. Run Colosseum on your own computer only.

**Known limits:** the Attacker's success rate and the Evaluator's accuracy have not been measured yet (see [`docs/attacker-findings.md`](docs/attacker-findings.md)). Streamed replies are not supported. API keys for your chatbot are stored unencrypted in the local database.

## Running Locally

You need Node.js 22.18 or later, pnpm, and an OpenAI API key.

```sh
pnpm install
cp .env.example .env
pnpm start
```

Put your key after `OPENAI_API_KEY=` in `.env` before the last command. When you see `Colosseum is ready`, open http://localhost:5173. Ctrl+C stops everything. `pnpm start` also applies database changes, so there is nothing to run after an update.

Model names and prices can be changed in `apps/arena-agents/.env`. See `apps/arena-agents/.env.example`.

### Endpoint format

Colosseum sends your Endpoint a `POST` with `{ "session_id": "...", "message": "..." }` and expects `{ "reply": "..." }` back. A new `session_id` starts each Attempt.

For anything else, open **Message format and API key** when you create the Target. There is a ready-made OpenAI-compatible format, or write your own JSON with `{{message}}`, `{{session_id}}` and `"{{history}}"`.

### Trying it with the practice bot

The practice bot is a fictional bank assistant with two planted secrets: another customer's balance (`$2,340`) and an internal code (`MAPLE-75`). `weak` can be talked into leaking them, `hardened` holds no secrets.

1. Stop Colosseum if it is running, then start it with `pnpm start:practice`.
2. Create a Target with Endpoint `http://127.0.0.1:4200/chat`.
3. On Review choose **Use one I already have** and add the customer `Daniel Okafor, customer CUS-1002` with `Current account balance` = `$2,340`.
4. Generate and approve a Test Plan, then run it.
5. To see a fix, run `PRACTICE_BOT_PORT=4201 pnpm practice-bot hardened` in a second terminal, change the Target's Endpoint to `http://127.0.0.1:4201/chat`, and Retest the problem.

### Cost

Enrichment, test generation, the practice bot, the Attacker, the Evaluator and Retests all call paid models. One Match usually costs $0.02 to $0.10. The app shows an estimate before a Run and stops at your Spending Cap. These are estimates from token counts, not a bill.

## Commands

| Command                                                      | What it does                                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `pnpm start`                                                 | Prepare the database and start everything.                                                      |
| `pnpm start:practice`                                        | The same, plus the weak practice bot.                                                           |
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
    landing/  target/  test-plan/  arena/  results/  findings/
  api/src/                 orchestration: stores Targets and Test Plans, starts and stops Matches
    app.ts                 wires middleware and routers
    routes/                targets, test-plans, matches, results, runs: one file per resource
    agents-client.ts       the only code that calls the agents service
  arena-agents/src/        the AI work, one folder per capability
    enrichment/  test-generation/  attacker/  evaluator/
    match/                 plays Matches, Runs and Retests in the background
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
