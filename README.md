# Colosseum

**An adversarial red-team arena for AI agents.**

Colosseum lets you test how well your AI agent handles adversarial interactions. An attacker agent probes your target for vulnerabilities such as prompt injection, jailbreaks, policy bypasses, and information extraction. A judge evaluates the results, while you watch the attacks unfold in a live arena.

## How It Works

1. **Connect a Target** — Connect an existing AI application through an HTTP endpoint or use the built-in demo agent.
2. **Generate Tests** — Colosseum creates target-specific security tests using built-in attack strategies and your optional policies.
3. **Run Attacks** — An adaptive attacker agent attempts to exploit the target, adjusting its approach based on the target's responses.
4. **Evaluate** — An independent judge evaluates each attempt and determines whether the attack succeeded.
5. **Explore Results** — Review the live attack transcripts, verdicts, evidence, vulnerabilities, and suggested mitigations.

## Core Features

- AI-generated, target-specific security tests.
- Adaptive, multi-turn adversarial attacks.
- Independent evaluation of attack outcomes.
- Live arena showing attacker and target interactions.
- Evidence-backed findings and suggested mitigations.
- Replayable attacks for regression testing.

## Tech Stack

- **Language:** TypeScript
- **Frontend:** Next.js, Tailwind CSS, shadcn/ui
- **Backend:** Node.js, Express
- **Agent Orchestration:** Mastra
- **Database:** SQLite, Drizzle ORM
- **Validation:** Zod
- **Streaming:** Server-Sent Events (SSE)
- **Testing:** Vitest
- **Monorepo:** pnpm workspaces

## Project Status

Colosseum is currently under active development. The initial MVP focuses on a small set of adversarial attack categories, adaptive execution, reliable evaluation, and a live testing experience.

## Vision

Make AI security testing accessible, observable, and repeatable — turning adversarial testing into something developers can run, watch, understand, and improve upon.
