export type BlindCueKind =
  | "difficulty"
  | "pattern"
  | "notes_mistakes"
  | "previous_work"
  | "upcoming_identity";

export interface BlindCueState {
  blindMode: boolean;
  revealedCues: readonly BlindCueKind[];
  suggestedAssistance: number | undefined;
}

export const BLIND_REVEAL_OPTIONS: readonly {
  cue: Exclude<BlindCueKind, "upcoming_identity">;
  label: string;
  description: string;
  suggestedLevel: number | undefined;
}[] = [
  {
    cue: "difficulty",
    label: "Reveal difficulty",
    description: "Show Easy / Medium / Hard rating",
    suggestedLevel: undefined,
  },
  {
    cue: "notes_mistakes",
    label: "Reveal notes & mistakes",
    description: "Show your saved notes and prior mistake tags (suggests level 1 · Hint)",
    suggestedLevel: 1,
  },
  {
    cue: "pattern",
    label: "Reveal pattern & topic",
    description: "Show curriculum topic, subtopic and sequence position (suggests level 2 · Guidance)",
    suggestedLevel: 2,
  },
  {
    cue: "previous_work",
    label: "Reveal previous work",
    description: "Show prior attempts, reflections and schedule history (suggests level 3 · Walkthrough)",
    suggestedLevel: 3,
  },
] as const;

export function suggestAssistanceLevel(
  revealedCues: readonly string[],
): number | undefined {
  let maxLevel: number | undefined;
  for (const cue of revealedCues) {
    const option = BLIND_REVEAL_OPTIONS.find((item) => item.cue === cue);
    if (option?.suggestedLevel !== undefined) {
      maxLevel =
        maxLevel === undefined ? option.suggestedLevel : Math.max(maxLevel, option.suggestedLevel);
    }
  }
  return maxLevel;
}

export function createBlindCueState(
  blindMode: boolean,
  revealedCues: readonly BlindCueKind[] = [],
): BlindCueState {
  const unique = Array.from(new Set(revealedCues));
  return {
    blindMode,
    revealedCues: unique,
    suggestedAssistance: suggestAssistanceLevel(unique),
  };
}

export function revealCue(state: BlindCueState, cue: BlindCueKind): BlindCueState {
  if (state.revealedCues.includes(cue)) {
    return state;
  }
  const nextRevealed = [...state.revealedCues, cue];
  return {
    ...state,
    revealedCues: nextRevealed,
    suggestedAssistance: suggestAssistanceLevel(nextRevealed),
  };
}

export function isCueConcealed(state: BlindCueState, cue: BlindCueKind): boolean {
  return state.blindMode && !state.revealedCues.includes(cue);
}
