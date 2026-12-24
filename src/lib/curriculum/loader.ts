import fs from "node:fs";
import path from "node:path";
import { parsePracticeTopic } from "./parser";
import type { TopicDetail } from "./types";

export function loadArraysTopic(): TopicDetail {
  const markdown = fs.readFileSync(
    path.join(process.cwd(), "DSA-Library-V2.md"),
    "utf8",
  );
  return parsePracticeTopic(markdown, 1);
}
