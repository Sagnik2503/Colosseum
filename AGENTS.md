## Project Context

Colosseum is an AI red-teaming and evaluation platform. It lets users test AI
applications against their defined policies and safety requirements through
automated, adaptive adversarial attacks.

The core workflow is:

1. A user registers an AI target and provides its context and policies.
2. A test-generation agent creates relevant test cases for that target.
3. An attacker agent executes attacks and adapts based on the target's responses.
4. An evaluator judges the responses against the provided policies and identifies
   violations with supporting evidence.
5. Users can observe the testing process in a live arena and review the results.

The goal is to make AI evaluation observable, repeatable, and evidence-based.
Colosseum should support different AI applications rather than being tied to
one specific model or provider.

When implementing features, preserve the separation between test generation,
attack execution, evaluation, and orchestration. Build incrementally and avoid
adding infrastructure or complexity before it is needed.

## Agent skills

### Issue tracker

Issues live as GitHub issues in `Sagnik2503/Colosseum`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles, label string equal to role name: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` plus `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Code Style & Validation

### Deep modules

- Write deep modules: a small, simple interface that hides a lot of functionality behind it.
- Prefer a few well-designed modules over many thin, shallow ones that just pass data along.
- Keep implementation details private. Callers should not need to know how a module works internally.
- Keep the separation between test generation, attack execution, evaluation, and orchestration. Each is its own deep module, and they talk only through narrow interfaces.
- Don't split code into extra files, layers, or abstractions until the complexity is real and needed.

### No comments

- Avoid writing comments. Make the code self-explanatory through clear names, small functions, and good structure.
- If code needs a comment to be understood, rename or restructure it instead.
- Don't leave commented-out code, TODO notes, or comments that restate what the code does.

### Validation loop

- Run `pnpm run check` after every change, before reporting the work as done.
- If it fails, fix the errors and run it again. Repeat until it passes cleanly.
- Never report a task as complete while `pnpm run check` is failing.
- Report the final result of the check in your summary.

## Grilling & Decision Making

- Whenever a discussion involves architectural, technical, or product decisions requiring user input, **MUST invoke the `grill-with-docs` skill**.
- Explain the context, why the decision matters, and unfamiliar technical terms before asking questions.
- Present realistic examples, explain each option's trade-offs and practical consequences, and recommend the best approach with justification.
- Cross-check proposed decisions against existing project decisions. Highlight conflicts or decisions that need revisiting.
- Ask clear, self-contained questions. Never make the user guess what is being asked.
- Summarize important decisions and obtain explicit approval before implementation.
- Grill progressively, one decision at a time. Never overwhelm the user with unrelated questions.

## Learning & Communication

- Whenever explaining code, technical concepts, architecture, features, or implementation decisions, **MUST invoke the `adhd` skill**.
- Explain the bigger picture and WHY before HOW.
- Use simple language, realistic examples, and small, manageable explanations.
- Break complex topics into smaller steps. Avoid information overload and unnecessary jargon.
- Connect new concepts to existing project knowledge.
- During implementation, explain unfamiliar tools, code, and design choices before asking the user to implement them.
- Prioritize understanding and retention over speed.

**When both skills apply, invoke both. Skill invocation means actually loading and following the skill instructions, not merely mentioning them. Never silently skip a required skill.**
