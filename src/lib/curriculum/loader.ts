import fs from "node:fs";
import path from "node:path";
import { parsePracticeCurriculum, parsePracticeTopic } from "./parser";
import type { PracticeCurriculum, TopicDetail } from "./types";

function readSourceLibrary(): string {
  return fs.readFileSync(path.join(process.cwd(), "DSA-Library-V2.md"), "utf8");
}

export function loadPracticeCurriculum(): PracticeCurriculum {
  return parsePracticeCurriculum(readSourceLibrary());
}

export function loadArraysTopic(): TopicDetail {
  return parsePracticeTopic(readSourceLibrary(), 1);
}
