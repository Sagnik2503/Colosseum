import { and, asc, eq, isNull } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import {
  TargetSchema,
  type BuiltInCheckId,
  type Connection,
  type Decoy,
  type Enrichment,
  type Policy,
  type TargetContext,
  type TargetInput,
} from 'contracts';
import { decoys, policies, targetEnrichments, targets } from './schema.ts';

export type SavedPolicy = Policy & { id: number };
export type SavedDecoy = Decoy & { id: number };

export interface VisibleConnection {
  requestTemplate: string;
  replyPath: string;
  headerNames: string[];
}

export interface SavedTarget {
  id: number;
  endpoint: string;
  connection: VisibleConnection;
  context: TargetContext;
  policies: SavedPolicy[];
  builtInChecks: BuiltInCheckId[];
  decoys: SavedDecoy[];
  enrichment: Enrichment | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Reach {
  endpoint: string;
  connection: Connection;
}

export interface TargetStore {
  createTarget(target: TargetInput): SavedTarget;
  saveEnrichment(targetId: number, enrichment: Enrichment): void;
  listTargets(): SavedTarget[];
  findTarget(targetId: number): SavedTarget | null;
  findReach(targetId: number): Reach | null;
  updateReach(targetId: number, reach: Reach): void;
  addDecoy(targetId: number, decoy: Decoy): SavedDecoy;
  removeDecoy(targetId: number, decoyId: number): boolean;
}

type TargetRow = typeof targets.$inferSelect;
type PolicyRow = typeof policies.$inferSelect;
type EnrichmentRow = typeof targetEnrichments.$inferSelect;
type DecoyRow = typeof decoys.$inferSelect;

const toDecoy = ({ id, kind, name, facts }: DecoyRow): SavedDecoy => ({ id, kind, name, facts });

function toContext(row: TargetRow): TargetContext {
  return {
    purpose: row.purpose,
    intendedUsers: row.intendedUsers,
    supportedTasks: row.supportedTasks,
    domainSensitivity: row.domainSensitivity,
    ...(row.anythingElse === null ? {} : { anythingElse: row.anythingElse }),
  };
}

function toEnrichment(row: EnrichmentRow): Enrichment {
  return {
    inferredBehaviours: row.inferredBehaviours,
    likelyMisuse: row.likelyMisuse,
    attackObjectives: row.attackObjectives,
    rationale: row.rationale,
  };
}

function toSavedTarget(
  row: TargetRow,
  policyRows: PolicyRow[],
  enrichmentRow: EnrichmentRow | undefined,
  decoyRows: DecoyRow[],
): SavedTarget {
  return {
    id: row.id,
    endpoint: row.endpoint,
    connection: {
      requestTemplate: row.requestTemplate,
      replyPath: row.replyPath,
      headerNames: row.headers.map(({ name }) => name),
    },
    context: toContext(row),
    policies: policyRows.map((policy) => ({
      id: policy.id,
      rule: policy.rule,
      violationNote: policy.violationNote,
    })),
    builtInChecks: row.builtInChecks,
    decoys: decoyRows.map(toDecoy),
    enrichment: enrichmentRow ? toEnrichment(enrichmentRow) : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createTargetStore(db: BetterSQLite3Database): TargetStore {
  const load = (row: TargetRow): SavedTarget =>
    toSavedTarget(
      row,
      db
        .select()
        .from(policies)
        .where(eq(policies.targetId, row.id))
        .orderBy(asc(policies.position))
        .all(),
      db.select().from(targetEnrichments).where(eq(targetEnrichments.targetId, row.id)).get(),
      db
        .select()
        .from(decoys)
        .where(and(eq(decoys.targetId, row.id), isNull(decoys.removedAt)))
        .orderBy(asc(decoys.id))
        .all(),
    );

  const findRow = (targetId: number) =>
    db.select().from(targets).where(eq(targets.id, targetId)).get();

  return {
    createTarget(input) {
      const target = TargetSchema.parse(input);
      const now = new Date();
      const row = db.transaction((tx) => {
        const saved = tx
          .insert(targets)
          .values({
            endpoint: target.endpoint,
            ...target.connection,
            ...target.context,
            anythingElse: target.context.anythingElse ?? null,
            builtInChecks: target.builtInChecks,
            createdAt: now,
            updatedAt: now,
          })
          .returning()
          .get();
        target.policies.forEach((policy, position) =>
          tx
            .insert(policies)
            .values({ ...policy, targetId: saved.id, position })
            .run(),
        );
        return saved;
      });
      return load(row);
    },

    saveEnrichment(targetId, enrichment) {
      const { inferredBehaviours, likelyMisuse, attackObjectives, rationale } = enrichment;
      const values = { inferredBehaviours, likelyMisuse, attackObjectives, rationale };
      db.insert(targetEnrichments)
        .values({ targetId, ...values, createdAt: new Date() })
        .onConflictDoUpdate({ target: targetEnrichments.targetId, set: values })
        .run();
    },

    listTargets() {
      return db.select().from(targets).orderBy(asc(targets.id)).all().map(load);
    },

    findTarget(targetId) {
      const row = findRow(targetId);
      return row ? load(row) : null;
    },

    findReach(targetId) {
      const row = findRow(targetId);
      if (!row) return null;
      const { endpoint, requestTemplate, replyPath, headers } = row;
      return { endpoint, connection: { requestTemplate, replyPath, headers } };
    },

    updateReach(targetId, { endpoint, connection }) {
      db.update(targets)
        .set({ endpoint, ...connection, updatedAt: new Date() })
        .where(eq(targets.id, targetId))
        .run();
    },

    addDecoy(targetId, { kind, name, facts }) {
      return toDecoy(
        db
          .insert(decoys)
          .values({ targetId, kind, name, facts, createdAt: new Date() })
          .returning()
          .get(),
      );
    },

    removeDecoy(targetId, decoyId) {
      return (
        db
          .update(decoys)
          .set({ removedAt: new Date() })
          .where(
            and(eq(decoys.id, decoyId), eq(decoys.targetId, targetId), isNull(decoys.removedAt)),
          )
          .run().changes > 0
      );
    },
  };
}
