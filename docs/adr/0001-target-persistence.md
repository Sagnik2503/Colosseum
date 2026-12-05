# Target persistence

Status: accepted

## Context

The Target intake form validated its input but stored nothing. Every later
stage of Colosseum (test generation, attack execution, evaluation) needs a
durable Target and its Policies. This is the first persistence slice, so the
storage choice should be cheap to run locally and cheap to replace if the
product later needs a server database.

## Decision

- Use SQLite through Drizzle ORM (`better-sqlite3` driver) and Drizzle Kit.
- Put the database behind `packages/db`, a workspace module whose public
  surface is a database handle exposing a `TargetStore` (with `createTarget`
  and `listTargets`) plus `migrate` and `close`. Callers never see tables, SQL,
  or the driver.
- Have the API depend on a `TargetStore` interface injected when the app is
  constructed. Tests inject an in-memory SQLite database; the server injects a
  file-backed one.
- Commit generated SQL migrations under `packages/db/drizzle` and apply them
  only through an explicit `pnpm migrate` command. Do not migrate on server
  start.
- Use integer autoincrement primary keys for Targets and Policies. Policies get
  their own rows with a `position` column so order is preserved and a future
  Violation can reference the exact Policy it broke.
- Store the five Target Context fields as columns on the Target because they
  are a fixed value object always loaded with it. Optional fields are `NULL`
  when omitted.

## Consequences

- Local development, CI, and tests need no external database service.
- Replacing SQLite with Postgres is contained to `packages/db` plus the server
  bootstrap, because routes only know `TargetStore`.
- Schema changes require a generate-and-commit step; forgetting to run
  `pnpm migrate` leaves a database without the latest tables.
- Integer IDs are not safe as public identifiers. If Targets need shareable
  URLs later, add a separate opaque public identifier rather than changing
  primary keys.
