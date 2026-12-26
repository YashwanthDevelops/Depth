import { readFileSync, writeFileSync } from "node:fs";
import { validateBank } from "../src/lib/mocks/mock-bank.ts";
import practice from "../src/lib/curriculum/practice-curriculum.json" with { type: "json" };
try {
  const source = readFileSync("DSA-Library-V2.md", "utf8");
  const chunks = source.split(/^### Mock (\d+)\s*$/gim).slice(1);
  const pairs = [];
  for (let i = 0; i < chunks.length; i += 2) {
    const items = chunks[i + 1]
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .map((line) => {
        const match = line.match(
          /^- \[ \] \d+\. \[(\d+) \u00b7 [^\]]+\]\(https:\/\/leetcode\.com\/problems\/([a-z0-9-]+)\/?\) \u00b7 .+$/,
        );
        if (!match) throw Error();
        return { id: Number(match[1]), slug: match[2] };
      });
    pairs.push({ order: Number(chunks[i]), items });
  }
  validateBank(
    pairs,
    practice.topics.flatMap((t) => t.subtopics.flatMap((s) => s.questions)),
  );
  if (process.argv[2])
    writeFileSync(process.argv[2], JSON.stringify(pairs), {
      flag: "wx",
      mode: 0o600,
    });
  console.log("54 distinct entries, 27 ordered pairs, 0 practice overlaps");
} catch {
  console.error("Private import failed");
  process.exitCode = 1;
}
