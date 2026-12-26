import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import type { CurriculumOverlay } from "@/lib/curriculum/overlay-types";
import { validateBank } from "./mock-bank";

const practice = loadPracticeCurriculum().topics.flatMap((t) =>
  t.subtopics.flatMap((s) => s.questions),
);

export function privateBank() {
  return validateBank(JSON.parse(process.env.DEPTH_MOCK_BANK ?? "null"), [
    ...practice,
  ]);
}

export function checkCatalog(edits: CurriculumOverlay["questions"]) {
  const questions = Object.values(edits);
  if (
    !questions.some((q) => q.isCustom || q.url || q.leetcodeId || q.externalId)
  )
    return true;
  const bank = privateBank();
  try {
    validateBank(bank, questions);
    return true;
  } catch {
    return false;
  }
}
