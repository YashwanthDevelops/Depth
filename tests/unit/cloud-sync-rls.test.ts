import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("workspace_sync isolates by owner account and enforces monotonic compare-and-swap", async () => {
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
    await db.exec(
      readFileSync("supabase/migrations/202612270002_sync.sql", "utf8"),
    );
    await db.exec(`insert into depth_private.owner values(true,'owner@example.org');
      set role authenticated;
      set app.uid='00000000-0000-0000-0000-000000000001';`);

    // Initial insert must start at revision 1 for the authenticated owner
    await expect(
      db.exec(
        "insert into workspace_sync(owner_id, revision, snapshot) values ('00000000-0000-0000-0000-000000000001', 2, '{\"schemaVersion\":2}')",
      ),
    ).rejects.toThrow(/Initial sync revision must be 1/);

    await expect(
      db.exec(
        "insert into workspace_sync(owner_id, revision, snapshot) values ('00000000-0000-0000-0000-000000000002', 1, '{\"schemaVersion\":2}')",
      ),
    ).rejects.toThrow(/row-level security/);

    await db.exec(
      "insert into workspace_sync(owner_id, revision, snapshot) values ('00000000-0000-0000-0000-000000000001', 1, '{\"schemaVersion\":2,\"step\":1}')",
    );

    await db.exec("reset role");
    await db.exec(
      readFileSync("supabase/migrations/202612270003_mock.sql", "utf8"),
    );
    await db.exec("set role authenticated");
    const start = () =>
      db.query("select start_mock('cycle-mock-01') as sitting");
    expect((await start()).rows).toEqual([{ sitting: null }]);
    await db.exec("begin");
    const slot = {
      id: "cycle-mock-01",
      cycleId: "cycle",
      pairOrder: 1,
      pairId: "mock-pair-01",
      status: "scheduled",
      scheduledDate: "2000-01-01",
      durationMinutes: 60,
    };
    const save = (revision: number) =>
      db.query("update workspace_sync set revision=$1, snapshot=$2", [
        revision,
        JSON.stringify({
          schemaVersion: 2,
          data: {
            plannerState: {
              activeCycle: {
                id: "cycle",
                status: "active",
                mockSlots: [
                  slot,
                  {
                    ...slot,
                    id: "cycle-mock-02",
                    pairId: "mock-pair-02",
                    pairOrder: 2,
                  },
                ],
              },
            },
          },
        }),
      ]);
    slot.scheduledDate = "2999-01-01";
    await save(2);
    expect((await start()).rows).toEqual([{ sitting: null }]);
    slot.scheduledDate = "2000-01-01";
    await save(3);
    await db.exec("set app.uid='00000000-0000-0000-0000-000000000002'");
    expect((await start()).rows).toEqual([{ sitting: null }]);
    await db.exec("set app.uid='00000000-0000-0000-0000-000000000001'");
    const first = (await start()).rows;
    expect(
      (await db.query("select start_mock('cycle-mock-02') as sitting")).rows,
    ).toEqual([{ sitting: null }]);
    expect(first[0]).toMatchObject({
      sitting: { pairOrder: 1, durationMinutes: 60 },
    });
    slot.durationMinutes = 90;
    await save(4);
    expect((await start()).rows).toEqual(first);
    await db.exec(`update workspace_sync set revision=5, snapshot=jsonb_set(snapshot,
      '{data,plannerState,mockSessions}', '[{"slotId":"cycle-mock-01"}]')`);
    expect((await start()).rows).toEqual([{ sitting: null }]);
    await db.exec("rollback");
    await db.exec("reset role; set role anon");
    await expect(start()).rejects.toThrow(/permission denied/);
    await db.exec("reset role; set role authenticated");
    // Duplicate initial insert fails with primary key conflict
    await expect(
      db.exec(
        "insert into workspace_sync(owner_id, revision, snapshot) values ('00000000-0000-0000-0000-000000000001', 1, '{\"schemaVersion\":2,\"step\":99}')",
      ),
    ).rejects.toThrow(/duplicate key|unique constraint/);

    // Atomic CAS succeeds for matching revision and increments by 1
    const casOk = await db.query<{ owner_id: string; revision: number }>(
      "update workspace_sync set revision = 2, snapshot = '{\"schemaVersion\":2,\"step\":2}' where owner_id = '00000000-0000-0000-0000-000000000001' and revision = 1 returning owner_id, revision",
    );
    expect(casOk.rows).toEqual([
      { owner_id: "00000000-0000-0000-0000-000000000001", revision: 2 },
    ]);

    // Stale CAS affects 0 rows
    const casStale = await db.query(
      "update workspace_sync set revision = 2, snapshot = '{\"schemaVersion\":2,\"step\":3}' where owner_id = '00000000-0000-0000-0000-000000000001' and revision = 1 returning owner_id, revision",
    );
    expect(casStale.rows).toEqual([]);

    // Trigger prevents non-monotonic or skipped revision jumps even if WHERE matches
    await expect(
      db.exec(
        "update workspace_sync set revision = 4 where owner_id = '00000000-0000-0000-0000-000000000001' and revision = 2",
      ),
    ).rejects.toThrow(/Stale or invalid sync revision/);

    // Delete is denied
    await expect(db.exec("delete from workspace_sync")).rejects.toThrow(
      /permission denied/,
    );

    // Other authenticated account cannot read, insert, or update
    await db.exec("set app.uid='00000000-0000-0000-0000-000000000002'");
    expect(
      (await db.query("select owner_id, revision from workspace_sync")).rows,
    ).toEqual([]);
    await expect(
      db.exec(
        "insert into workspace_sync(owner_id, revision, snapshot) values ('00000000-0000-0000-0000-000000000002', 1, '{\"schemaVersion\":2}')",
      ),
    ).rejects.toThrow(/row-level security/);
    const otherUpdate = await db.query(
      "update workspace_sync set revision = 3, snapshot = '{\"schemaVersion\":2}' where owner_id = '00000000-0000-0000-0000-000000000001' and revision = 2 returning owner_id",
    );
    expect(otherUpdate.rows).toEqual([]);

    // Anon is denied
    await db.exec("set role anon");
    await expect(
      db.query("select owner_id from workspace_sync"),
    ).rejects.toThrow(/permission denied/);

    // Owner still sees their untouched revision 2 snapshot
    await db.exec(
      "set role authenticated; set app.uid='00000000-0000-0000-0000-000000000001'",
    );
    expect(
      (await db.query("select revision, snapshot from workspace_sync")).rows,
    ).toEqual([{ revision: 2, snapshot: { schemaVersion: 2, step: 2 } }]);
  } finally {
    await db.close();
  }
}, 20000);
