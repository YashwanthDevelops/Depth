import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import type { CurriculumOverlay } from "@/lib/curriculum/overlay-types";
import { validateBank } from "./mock-bank";

const practice = loadPracticeCurriculum().topics.flatMap((t) =>
  t.subtopics.flatMap((s) => s.questions),
);

export function privateBank(extra: Parameters<typeof validateBank>[1] = []) {
  return validateBank(JSON.parse(process.env.DEPTH_MOCK_BANK ?? "null"), [
    ...practice,
    ...extra,
  ]);
}

export function checkCatalog(overlay: CurriculumOverlay | null) {
  const edits = Object.values(overlay?.questions ?? {});
  if (edits.some((q) => q.isCustom || q.url || q.leetcodeId || q.externalId))
    privateBank(edits);
}
