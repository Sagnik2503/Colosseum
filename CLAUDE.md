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

## Validation Loop

1. Run `pnpm run check` after every change. Fix failures and rerun until it passes cleanly.
2. For full-stack changes, also verify the feature yourself with the Playwright MCP:
   - Start the app and use the feature you built like a real user would.
   - Try the happy path, then edge cases and failure cases (empty input, errors, slow responses).
   - Confirm the UI and the backend work together, not just that the code compiles.
   - If something is broken, fix it and repeat both checks.
3. Never report a task as complete while `pnpm run check` fails or the feature is not working in the browser.
4. Report the result of both checks in your summary.

## Implementation Brief

After every implementation, before asking for anything else, give me a brief I can follow without reading the code:

- **What was done:** what I can do now that I couldn't before, in plain language, in at most five points.
- **How to test it myself:** numbered steps with exact commands or clicks, what I should see at each step, and roughly how long it takes. Say which steps need an API key or cost money. Include at least one failure case.
- **Not verified:** what you did not test, and any known problems.

Run the test steps yourself before giving them to me, and mark any you could not run.

## PR Evidence

For full-stack changes that affect what the user sees, add before/after screenshots to the PR. This supplements the PR skill; raise the PR with it as normal.

- Capture "before" on the base branch before changing code, and "after" once the feature works. Same screens, same state, same viewport. Name them `<screen>-before.png` and `<screen>-after.png`.
- After raising the PR, use the Playwright browser to edit the description and upload the images through GitHub's web upload. Put them under "Before" and "After" headings with a one-line caption each. Confirm they render.
- If the browser isn't logged into GitHub, stop and ask me to log in. Never commit images to the repo.
- Screenshots are saved inside the repo in `.playwright-mcp/` (the Playwright MCP default), which is gitignored so they are never committed.
- Cleanup: once the images render on the PR, delete `.playwright-mcp/` and confirm it no longer exists and `git status` shows no stray image files. Because the folder is gitignored, check with `ls`, not only `git status`.
- Skip for refactors, backend-only, or config changes, and say so in the PR.

## Grilling & Decision Making

## Grilling Instructions

- Whenever a discussion involves architectural, technical, or product decisions requiring user input, **MUST invoke the `grill-with-docs` skill**.
- **Ask descriptive, well-explained questions, not short or generic one-liners.** Each question should feel like a small decision discussion that helps me understand the problem before making a choice.
- Before asking a question, explain the context, why the decision matters, and how it affects the overall feature or architecture.
- Explain unfamiliar technical terms in simple language. Never assume I already understand the concepts being discussed.
- Use realistic examples and scenarios to demonstrate how different approaches would work in the actual product.
- Present the available options, explaining what each means, its advantages, disadvantages, trade-offs, and practical consequences.
- Always provide your recommended approach and explain why you consider it the best choice.
- Structure questions conversationally: provide sufficient background, explore alternatives, explain trade-offs, give a recommendation, and then ask one clear decision-oriented question.
- Avoid mechanically following a rigid template. Keep the discussion natural, engaging, and educational.
- Ask **one major decision at a time**. Build subsequent questions based on my previous answers rather than overwhelming me with unrelated questions.
- Challenge my assumptions, identify overlooked requirements, edge cases, and potential gaps instead of simply agreeing with my suggestions.
- Cross-check proposed decisions against existing project documentation, architecture decisions, glossary, and previous discussions. Highlight conflicts and explain them.
- Keep MVP requirements in mind. Distinguish between essential functionality and improvements that can wait. Avoid unnecessary complexity and overengineering.
- Maintain a concise but sufficiently descriptive communication style. Do not sacrifice useful explanations just to keep questions short.
- Summarize important decisions, identify unresolved questions, and obtain my explicit approval before finalizing major decisions or proceeding with implementation.

## Learning & Communication

- Whenever explaining code, technical concepts, architecture, features, or implementation decisions, **MUST invoke the `i-have-adhd` skill**.
- Explain the bigger picture and WHY before HOW.
- Use simple language, realistic examples, and small, manageable explanations.
- Break complex topics into smaller steps. Avoid information overload and unnecessary jargon.
- Connect new concepts to existing project knowledge.
- During implementation, explain unfamiliar tools, code, and design choices before asking the user to implement them.
- Prioritize understanding and retention over speed.

**When both skills apply, invoke both. Skill invocation means actually loading and following the skill instructions, not merely mentioning them. Never silently skip a required skill.**
