import next from "next";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
while (
  !(await fetch("http://127.0.0.1:3150/manifest.webmanifest").catch(() => null))
    ?.ok
)
  await delay(500);
Object.assign(process.env, {
  DEPTH_ORIGIN: "http://127.0.0.1:3151",
  SUPABASE_URL: "http://127.0.0.1:3152",
  DEPTH_OWNER_EMAIL: "owner@example.org",
  DEPTH_MOCK_BANK: JSON.stringify(Array.from({ length: 27 }, (_, i) => ({
    order: i + 1,
    items: [0, 1].map(j => ({ id: 90000 + 2*i+j, slug: "fiction-" + (2*i+j) })),
  }))),
  SUPABASE_PUBLISHABLE_KEY: "test",
});
const app = next({ dev: false, hostname: "127.0.0.1", port: 3151 });
await app.prepare();
createServer(app.getRequestHandler()).listen(3151, "127.0.0.1");
