## Agent skills

### Issue tracker

Issues live as GitHub issues in `Sagnik2503/Colosseum`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles, label string equal to role name: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` plus `docs/adr/` at the repo root. See `docs/agents/domain.md`.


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
