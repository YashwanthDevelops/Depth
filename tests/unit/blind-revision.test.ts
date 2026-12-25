import { describe, expect, it } from "vitest";
import {
  createBlindCueState,
  isCueConcealed,
  revealCue,
  suggestAssistanceLevel,
} from "@/lib/learning/blind-revision";

describe("blind revision concealment and reveal assistance", () => {
  it("conceals pattern, difficulty, notes/mistakes, previous work and upcoming identities by default in blind mode", () => {
    const blind = createBlindCueState(true);
    expect(isCueConcealed(blind, "pattern")).toBe(true);
    expect(isCueConcealed(blind, "difficulty")).toBe(true);
    expect(isCueConcealed(blind, "notes_mistakes")).toBe(true);
    expect(isCueConcealed(blind, "previous_work")).toBe(true);
    expect(isCueConcealed(blind, "upcoming_identity")).toBe(true);
    expect(blind.suggestedAssistance).toBeUndefined();

    const guided = createBlindCueState(false);
    expect(isCueConcealed(guided, "pattern")).toBe(false);
    expect(isCueConcealed(guided, "difficulty")).toBe(false);
    expect(isCueConcealed(guided, "previous_work")).toBe(false);
  });

  it("tracks explicit reveals and suggests an escalating, correctable assistance level", () => {
    let state = createBlindCueState(true);
    state = revealCue(state, "difficulty");
    expect(isCueConcealed(state, "difficulty")).toBe(false);
    expect(suggestAssistanceLevel(state.revealedCues)).toBeUndefined();

    state = revealCue(state, "notes_mistakes");
    expect(state.suggestedAssistance).toBe(1);

    state = revealCue(state, "pattern");
    expect(state.suggestedAssistance).toBe(2);

    state = revealCue(state, "previous_work");
    expect(state.suggestedAssistance).toBe(3);
  });
});
