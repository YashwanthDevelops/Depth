import type { DepthDataSnapshot } from "./backup-types";

export function releasedOnly(source: DepthDataSnapshot) {
  const data = structuredClone(source);
  const p = data.plannerState;
  if (!p) return data;
  p.mockAssessmentDrafts = [];
  const history = p.mockHistory ?? [];
  p.mockSessions = (p.mockSessions ?? []).filter((s) =>
    history.some((h) => h.sessionId === s.id),
  );
  for (const session of p.mockSessions) {
    // Keep timing evidence for reports. Released prompts live in review items.
    for (const q of session.questions) q.prompt = "";
    const entry = history.find((h) => h.sessionId === session.id)!;
    for (const q of [
      ...session.questions,
      ...(session.submission?.questions ?? []),
    ]) {
      if (
        !entry.questions.some(
          (item) => item.itemId === q.itemId && item.releasedToRevision,
        )
      ) {
        q.label = "Unreleased";
        q.workText = "";
      }
    }
  }
  for (const h of history)
    for (const q of h.questions)
      if (!q.releasedToRevision) {
        q.label = "Unreleased";
        q.note = "";
      }
  return data;
}
