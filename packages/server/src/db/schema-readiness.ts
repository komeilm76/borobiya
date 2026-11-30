import { readFileSync } from "node:fs";
import { responderIconSchema } from "@borobiya/shared";

const journal = JSON.parse(readFileSync(new URL("../../drizzle/meta/_journal.json", import.meta.url), "utf8")) as {
  entries: { tag: string; when: number }[];
};
const latest = journal.entries.at(-1);
if (!latest) throw new Error("The database migration journal is empty.");

export const REQUIRED_MIGRATION = latest.tag;
export const REQUIRED_MIGRATION_TIMESTAMP = latest.when;

export interface SchemaReadiness {
  readonly latestAppliedAt: number | null;
  readonly missingTables: readonly string[];
  readonly missingColumns: readonly string[];
  readonly invalidConstraints: readonly string[];
  readonly ready: boolean;
}

const missionPolicyColumns = ["rescuer_visible_to_requester", "requester_visible_to_rescuer",
  "admin_visible_to_requester", "admin_visible_to_rescuer"] as const;

/** Read-only schema probe against the API's database. A journal row alone cannot
 * prove that mission policy columns, supported category symbols, or trip permissions still exist after schema drift. */
export async function checkSchemaReadiness(query: (sql: string) => Promise<readonly Record<string, unknown>[]>): Promise<SchemaReadiness> {
  const [tables] = await query(`SELECT
    to_regclass('drizzle.__drizzle_migrations')::text AS journal,
    to_regclass('public.mission_proposals')::text AS proposals,
    to_regclass('public.missions')::text AS missions,
    to_regclass('public.mission_track_points')::text AS track_points,
    to_regclass('public.mission_suggested_routes')::text AS suggested_routes,
    to_regclass('public.location_trips')::text AS location_trips,
    to_regclass('public.categories')::text AS categories,
    to_regclass('public.users')::text AS users`);
  const missingTables = ([
    ["drizzle.__drizzle_migrations", tables?.journal],
    ["public.mission_proposals", tables?.proposals],
    ["public.missions", tables?.missions],
    ["public.mission_track_points", tables?.track_points],
    ["public.mission_suggested_routes", tables?.suggested_routes],
    ["public.location_trips", tables?.location_trips],
    ["public.categories", tables?.categories],
    ["public.users", tables?.users]
  ] as const).filter(([, found]) => !found).map(([name]) => name);
  const present = tables?.missions ? await query(`SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'missions'
      AND column_name IN ('rescuer_visible_to_requester', 'requester_visible_to_rescuer',
        'admin_visible_to_requester', 'admin_visible_to_rescuer')`) : [];
  const found = new Set(present.map((row) => row.column_name));
  const iconColumns = tables?.categories || tables?.users ? await query(`SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name IN ('categories', 'users') AND column_name = 'responder_icon'`) : [];
  const iconTables = new Set(iconColumns.map((row) => row.table_name));
  const missingColumns = [
    ...(tables?.missions ? missionPolicyColumns.filter((name) => !found.has(name)) : []),
    ...(["categories", "users"] as const)
      .filter((table) => tables?.[table] && !iconTables.has(table))
      .map((table) => `${table}.responder_icon`)
  ];
  // A journal from another branch can be newer than a migration that tightened the
  // icon allowlist. Check the actual constraints as well as the column: otherwise
  // valid category choices pass Zod but fail later as SQLSTATE 23514 on save.
  const invalidConstraints: string[] = [];
  for (const table of ["categories", "users"] as const) {
    if (!tables?.[table] || !iconTables.has(table)) continue;
    const name = `${table}_responder_icon_check`;
    const [constraint] = await query(`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE conrelid = to_regclass('public.${table}') AND contype = 'c' AND conname = '${name}'`);
    const definition = constraint?.definition;
    // pg_get_constraintdef may add casts and ARRAY syntax; extract quoted choices
    // rather than comparing its PostgreSQL-version-specific formatting. Detect
    // missing or extra literals, not merely a check with the right name.
    const choices = typeof definition === "string"
      ? new Set([...definition.matchAll(/'([^']+)'/g)].map((match) => match[1])) : new Set<string>();
    if (typeof definition !== "string" || !definition.includes("responder_icon") ||
      choices.size !== responderIconSchema.options.length ||
      !responderIconSchema.options.every((icon) => choices.has(icon))) {
      invalidConstraints.push(name);
    }
  }
  const [last] = tables?.journal ? await query("SELECT max(created_at) AS latest FROM drizzle.__drizzle_migrations") : [];
  const timestamp = last?.latest == null ? null : Number(last.latest);
  const latestAppliedAt = timestamp !== null && Number.isFinite(timestamp) ? timestamp : null;
  return { latestAppliedAt, missingTables, missingColumns, invalidConstraints,
    ready: missingTables.length === 0 && missingColumns.length === 0 && invalidConstraints.length === 0 && latestAppliedAt !== null &&
      latestAppliedAt >= REQUIRED_MIGRATION_TIMESTAMP };
}

export function schemaReadinessMessage(state: SchemaReadiness): string {
  const missing = state.missingTables.length ? ` Missing tables: ${state.missingTables.join(", ")}.` : "";
  const columns = state.missingColumns.length ? ` Missing columns: ${state.missingColumns.join(", ")}.` : "";
  const constraints = state.invalidConstraints.length ? ` Missing or outdated constraints: ${state.invalidConstraints.join(", ")}.` : "";
  const drift = state.latestAppliedAt !== null && state.latestAppliedAt >= REQUIRED_MIGRATION_TIMESTAMP &&
    (state.missingTables.length > 0 || state.missingColumns.length > 0 || state.invalidConstraints.length > 0);
  if (drift) return `Database migration checkpoint is at or beyond ${REQUIRED_MIGRATION}, but required schema objects are missing or incompatible.${missing}${columns}${constraints} ` +
    "Stop: back up and reconcile the database with an operator; rerunning migrations cannot repair a checkpoint that is already newer. " +
    "Do not delete the database volume or edit the migration journal.";
  return `Database schema is behind the checked-in ${REQUIRED_MIGRATION} migration.${missing}${columns}${constraints} ` +
    "Apply the reviewed migrations to the SAME database as the API with " +
    "`bun --filter @borobiya/server db:migrate:runtime` (host) or " +
    "`docker compose run --rm --build api bun src/db/migrate.ts` (Compose). " +
    "Do not reset or delete the database volume.";
}
