import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { checkSchemaReadiness, REQUIRED_MIGRATION, REQUIRED_MIGRATION_TIMESTAMP, schemaReadinessMessage } from "./schema-readiness";

describe("proposal/mission database readiness", () => {
  it("probes the process database before serving HTTP, without auto-migrating", () => {
    const server = readFileSync(new URL("../server.ts", import.meta.url), "utf8");
    const check = server.indexOf("await checkSchemaReadiness(");
    const listen = server.indexOf("await app.listen(");
    expect(check).toBeGreaterThan(0);
    expect(listen).toBeGreaterThan(check);
    expect(server.indexOf("await createFastifyApp(")).toBeGreaterThan(check);
    expect(server).not.toContain("await migrate(");
    expect(server).toContain("schemaReadinessMessage(state)");
    const runner = readFileSync(new URL("./migrate.ts", import.meta.url), "utf8");
    expect(runner.indexOf("await checkSchemaReadiness(")).toBeGreaterThan(runner.indexOf("await migrate("));
    expect(runner.indexOf("Database migrations applied and required schema verified.")).toBeGreaterThan(
      runner.indexOf("await checkSchemaReadiness("));
  });

  it("does not report readiness when a current journal still has the old category icon constraint", async () => {
    const pg = new PGlite();
    const check = () => checkSchemaReadiness(async (sql) => (await pg.query(sql)).rows as Record<string, unknown>[]);
    try {
      await pg.exec(`CREATE SCHEMA drizzle;
        CREATE TABLE drizzle.__drizzle_migrations (created_at bigint NOT NULL);
        CREATE TABLE mission_proposals (id uuid PRIMARY KEY);
        CREATE TABLE missions (id uuid PRIMARY KEY,
          rescuer_visible_to_requester boolean, requester_visible_to_rescuer boolean,
          admin_visible_to_requester boolean, admin_visible_to_rescuer boolean);
        CREATE TABLE mission_track_points (id bigint PRIMARY KEY);
        CREATE TABLE mission_suggested_routes (id uuid PRIMARY KEY);
        CREATE TABLE location_trips (session_id uuid PRIMARY KEY);
        CREATE TABLE categories (id uuid PRIMARY KEY, responder_icon varchar(16) NOT NULL DEFAULT 'general',
          CONSTRAINT categories_responder_icon_check CHECK (responder_icon IN
            ('general', 'medical', 'fire', 'mountain', 'water', 'transport', 'animal')));
        CREATE TABLE users (id uuid PRIMARY KEY, responder_icon varchar(16) NOT NULL DEFAULT 'general',
          CONSTRAINT users_responder_icon_check CHECK (responder_icon IN
            ('general', 'medical', 'fire', 'mountain', 'water', 'transport', 'animal')));`);
      await pg.query("INSERT INTO drizzle.__drizzle_migrations (created_at) VALUES ($1)", [REQUIRED_MIGRATION_TIMESTAMP]);
      const stale = await check();
      expect(stale).toMatchObject({ ready: false, missingColumns: [], missingTables: [], invalidConstraints: [
        "categories_responder_icon_check", "users_responder_icon_check"
      ] });
      expect(schemaReadinessMessage(stale)).toContain("rerunning migrations cannot repair a checkpoint");
      expect(schemaReadinessMessage(stale)).toContain("categories_responder_icon_check");
      await expect(pg.query("INSERT INTO categories (id, responder_icon) VALUES ($1, 'technical')",
        ["00000000-0000-4000-8000-000000000001"])).rejects.toMatchObject({ code: "23514" });
      const expansion = readFileSync(new URL("../../drizzle/0026_nifty_sebastian_shaw.sql", import.meta.url), "utf8");
      await pg.exec(expansion.replaceAll("--> statement-breakpoint", ""));
      expect(await check()).toMatchObject({ ready: true, invalidConstraints: [] });
      await pg.query("INSERT INTO categories (id, responder_icon) VALUES ($1, 'technical')",
        ["00000000-0000-4000-8000-000000000001"]);
      await pg.query("INSERT INTO users (id, responder_icon) VALUES ($1, 'ride')",
        ["00000000-0000-4000-8000-000000000002"]);
      await pg.exec('ALTER TABLE categories DROP CONSTRAINT categories_responder_icon_check;');
      expect((await check()).invalidConstraints).toEqual(["categories_responder_icon_check"]);
      const userCheck = expansion.match(/ALTER TABLE "users" ADD CONSTRAINT[^;]+;/)?.[0];
      if (!userCheck) throw new Error("Missing user icon constraint in migration");
      await pg.exec('ALTER TABLE users DROP CONSTRAINT users_responder_icon_check;');
      await pg.exec(userCheck.replace("'ride')", "'ride', 'unexpected')"));
      expect((await check()).invalidConstraints).toEqual([
        "categories_responder_icon_check", "users_responder_icon_check"
      ]);
      expect((await pg.query<{ count: number }>("SELECT count(*)::integer AS count FROM categories")).rows[0]?.count).toBe(1);
    } finally {
      await pg.close();
    }
  });

  it("identifies missing tables and an out-of-date journal without modifying the database", async () => {
    const pg = new PGlite();
    const check = () => checkSchemaReadiness(async (sql) => (await pg.query(sql)).rows as Record<string, unknown>[]);
    try {
      const empty = await check();
      expect(empty).toMatchObject({ ready: false, latestAppliedAt: null });
      expect(empty.missingTables).toEqual([
        "drizzle.__drizzle_migrations", "public.mission_proposals", "public.missions",
        "public.mission_track_points", "public.mission_suggested_routes", "public.location_trips", "public.categories", "public.users"
      ]);
      expect(empty.missingColumns).toEqual([]);
      expect(schemaReadinessMessage(empty)).toContain("db:migrate:runtime");
      expect(schemaReadinessMessage(empty)).not.toContain("postgresql://");

      await pg.exec(`CREATE SCHEMA drizzle;
        CREATE TABLE drizzle.__drizzle_migrations (created_at bigint NOT NULL);
        CREATE TABLE public.mission_proposals (id uuid PRIMARY KEY);
        CREATE TABLE public.missions (id uuid PRIMARY KEY);
        CREATE TABLE public.categories (id uuid PRIMARY KEY);
        CREATE TABLE public.users (id uuid PRIMARY KEY);`);
      await pg.query("INSERT INTO drizzle.__drizzle_migrations (created_at) VALUES ($1)", [REQUIRED_MIGRATION_TIMESTAMP - 1]);
      const old = await check();
      expect(old).toMatchObject({ ready: false, latestAppliedAt: REQUIRED_MIGRATION_TIMESTAMP - 1 });
      expect(old.missingTables).toEqual(["public.mission_track_points", "public.mission_suggested_routes", "public.location_trips"]);
      expect(old.missingColumns).toEqual([
        "rescuer_visible_to_requester", "requester_visible_to_rescuer",
        "admin_visible_to_requester", "admin_visible_to_rescuer", "categories.responder_icon", "users.responder_icon"
      ]);
      // Every reported URL selects the whole missions row, including these four new
      // columns; an empty table is enough to reproduce SQLSTATE 42703.
      await expect(pg.query('SELECT "admin_visible_to_requester" FROM missions')).rejects.toMatchObject({ code: "42703" });
      expect(schemaReadinessMessage(old)).toContain("db:migrate:runtime");

      await pg.query("INSERT INTO drizzle.__drizzle_migrations (created_at) VALUES ($1)", [REQUIRED_MIGRATION_TIMESTAMP]);
      const drift = await check();
      expect(drift.ready).toBe(false); // A forged/partially restored journal must never pass.
      expect(schemaReadinessMessage(drift)).toContain("rerunning migrations cannot repair a checkpoint");
      await pg.exec(`ALTER TABLE public.missions ADD COLUMN rescuer_visible_to_requester boolean DEFAULT true NOT NULL;
        ALTER TABLE public.missions ADD COLUMN requester_visible_to_rescuer boolean DEFAULT true NOT NULL;
        ALTER TABLE public.missions ADD COLUMN admin_visible_to_requester boolean DEFAULT false NOT NULL;
        ALTER TABLE public.missions ADD COLUMN admin_visible_to_rescuer boolean DEFAULT false NOT NULL;
        CREATE TABLE public.mission_track_points (id bigint PRIMARY KEY);
        CREATE TABLE public.mission_suggested_routes (id uuid PRIMARY KEY);
        CREATE TABLE public.location_trips (session_id uuid PRIMARY KEY);`);
      expect((await check()).missingColumns).toContain("categories.responder_icon");
      await pg.exec(`ALTER TABLE public.categories ADD COLUMN responder_icon varchar(16) DEFAULT 'general' NOT NULL;
        ALTER TABLE public.users ADD COLUMN responder_icon varchar(16) DEFAULT 'general' NOT NULL;`);
      expect((await check()).invalidConstraints).toEqual([
        "categories_responder_icon_check", "users_responder_icon_check"
      ]);
      const expansion = readFileSync(new URL("../../drizzle/0026_nifty_sebastian_shaw.sql", import.meta.url), "utf8");
      // This fixture predates both check constraints, unlike the migration's normal starting state.
      for (const table of ["categories", "users"]) {
        const statement = expansion.match(new RegExp(`ALTER TABLE "${table}" ADD CONSTRAINT[^;]+;`))?.[0];
        if (!statement) throw new Error(`Missing ${table} icon constraint in migration`);
        await pg.exec(statement);
      }
      expect(await check()).toMatchObject({ ready: true, missingTables: [], missingColumns: [], invalidConstraints: [],
        latestAppliedAt: REQUIRED_MIGRATION_TIMESTAMP });
      expect(REQUIRED_MIGRATION).toMatch(/^\d{4}_/);
    } finally {
      await pg.close();
    }
  });
});
