import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("only the configured Google owner can read or change the preference", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
      create table auth.users(id uuid,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);
      create table auth.identities(user_id uuid,provider text,identity_data jsonb);
      insert into auth.users values
        ('00000000-0000-0000-0000-000000000001','owner@example.org',now(),'{"provider":"google"}'),
        ('00000000-0000-0000-0000-000000000002','other@example.org',now(),'{"provider":"google"}');
      insert into auth.identities select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users;
    `);
    await db.exec(
      readFileSync("supabase/migrations/202612260001_workspace.sql", "utf8"),
    );
    await db.exec(
      readFileSync("supabase/migrations/202612270001_migration.sql", "utf8"),
    );
    await db.exec(`insert into depth_private.owner values(true,'owner@example.org');
      set role authenticated; set app.uid='00000000-0000-0000-0000-000000000001';
      insert into workspace_preferences(landing_page) values('planner');
      update workspace_preferences set landing_page='problems';`);
    const insert =
      "insert into workspace_migrations(snapshot) values ('{\"schemaVersion\":2}') on conflict(singleton) do nothing";
    await db.exec(insert);
    await db.exec(insert);
    await db.exec(insert);
    const snapshots = "select snapshot from workspace_migrations";
    expect((await db.query(snapshots)).rows).toEqual([
      { snapshot: { schemaVersion: 2 } },
    ]);
    await expect(db.exec("delete from workspace_migrations")).rejects.toThrow(
      /permission denied/,
    );
    await db.exec("reset role");
    await expect(
      db.exec(
        "insert into auth.users(email,raw_app_meta_data) values ('stranger@example.org','{}')",
      ),
    ).rejects.toThrow(/Registration disabled/);
    await db.exec("set role authenticated");
    const read = "select landing_page from workspace_preferences";
    const write =
      "insert into workspace_preferences(landing_page) values('planner') on conflict(singleton) do update set landing_page='planner'";
    await db.exec("set app.uid='00000000-0000-0000-0000-000000000002'");
    expect((await db.query(read)).rows).toEqual([]);
    expect((await db.query(snapshots)).rows).toEqual([]);
    await expect(db.exec(insert)).rejects.toThrow(/row-level security/);
    await expect(db.exec(write)).rejects.toThrow(/row-level security/);
    await db.exec(
      "update workspace_preferences set landing_page='planner'; set role anon",
    );
    for (const query of [read, write, snapshots, insert])
      await expect(db.exec(query)).rejects.toThrow(/permission denied/);
    await db.exec(
      "set role authenticated; set app.uid='00000000-0000-0000-0000-000000000001'",
    );
    expect((await db.query(read)).rows).toEqual([{ landing_page: "problems" }]);
  } finally {
    await db.close();
  }
}, 20000);
