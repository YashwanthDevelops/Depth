import { describe, expect, it } from "vitest";
import {
  enterFocusMode,
  exitFocusMode,
  INITIAL_FOCUS_MODE_STATE,
  toggleFocusMode,
} from "@/lib/shell/focus-mode";

describe("focus mode state", () => {
  it("captures both panel states on enter and restores them on exit", () => {
    const entered = enterFocusMode(INITIAL_FOCUS_MODE_STATE, {
      railCollapsed: true,
      rightPanelCollapsed: false,
    });

    expect(entered.active).toBe(true);
    expect(entered.snapshot).toEqual({
      railCollapsed: true,
      rightPanelCollapsed: false,
    });

    const exited = exitFocusMode(entered);
    expect(exited.nextState).toEqual(INITIAL_FOCUS_MODE_STATE);
    expect(exited.restored).toEqual({
      railCollapsed: true,
      rightPanelCollapsed: false,
    });
  });

  it("preserves the original snapshot if enter is called while already active", () => {
    const entered = enterFocusMode(INITIAL_FOCUS_MODE_STATE, {
      railCollapsed: false,
      rightPanelCollapsed: true,
    });

    const reEntered = enterFocusMode(entered, {
      railCollapsed: true,
      rightPanelCollapsed: false,
    });

    expect(reEntered).toEqual(entered);
  });

  it("toggles between active and inactive while restoring previous panel states", () => {
    const on = toggleFocusMode(INITIAL_FOCUS_MODE_STATE, {
      railCollapsed: true,
      rightPanelCollapsed: true,
    });

    expect(on.nextState.active).toBe(true);
    expect(on.restored).toBeNull();

    const off = toggleFocusMode(on.nextState, {
      railCollapsed: false,
      rightPanelCollapsed: false,
    });

    expect(off.nextState).toEqual(INITIAL_FOCUS_MODE_STATE);
    expect(off.restored).toEqual({
      railCollapsed: true,
      rightPanelCollapsed: true,
    });
  });

  it("returns null restored snapshot when exiting while inactive", () => {
    const result = exitFocusMode(INITIAL_FOCUS_MODE_STATE);
    expect(result.nextState).toEqual(INITIAL_FOCUS_MODE_STATE);
    expect(result.restored).toBeNull();
  });
});
