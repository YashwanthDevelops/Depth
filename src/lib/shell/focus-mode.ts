export interface FocusModeSnapshot {
  railCollapsed: boolean;
  rightPanelCollapsed: boolean;
}

export interface FocusModeState {
  active: boolean;
  snapshot: FocusModeSnapshot | null;
}

export interface FocusModeTransitionResult {
  nextState: FocusModeState;
  restored: FocusModeSnapshot | null;
}

export const INITIAL_FOCUS_MODE_STATE: FocusModeState = {
  active: false,
  snapshot: null,
};

export function enterFocusMode(
  state: FocusModeState,
  currentPanels: FocusModeSnapshot,
): FocusModeState {
  if (state.active) {
    return state;
  }

  return {
    active: true,
    snapshot: {
      railCollapsed: currentPanels.railCollapsed,
      rightPanelCollapsed: currentPanels.rightPanelCollapsed,
    },
  };
}

export function exitFocusMode(state: FocusModeState): FocusModeTransitionResult {
  if (!state.active) {
    return {
      nextState: state,
      restored: null,
    };
  }

  return {
    nextState: INITIAL_FOCUS_MODE_STATE,
    restored: state.snapshot,
  };
}

export function toggleFocusMode(
  state: FocusModeState,
  currentPanels: FocusModeSnapshot,
): FocusModeTransitionResult {
  if (state.active) {
    return exitFocusMode(state);
  }

  return {
    nextState: enterFocusMode(state, currentPanels),
    restored: null,
  };
}
