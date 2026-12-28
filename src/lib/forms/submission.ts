export type FormSubmissionStatus = "idle" | "pending" | "error" | "success";

export interface FormSubmissionState {
  status: FormSubmissionStatus;
  error: string | null;
  message: string | null;
  canRetry: boolean;
  attempts: number;
}

export type FormSubmissionAction =
  | { type: "submit_start" }
  | { type: "submit_success"; message: string }
  | { type: "submit_error"; error: string }
  | { type: "validation_error"; error: string }
  | { type: "input_change" }
  | { type: "reset" };

export function createInitialSubmissionState(): FormSubmissionState {
  return {
    status: "idle",
    error: null,
    message: null,
    canRetry: false,
    attempts: 0,
  };
}

export function submissionReducer(
  state: FormSubmissionState,
  action: FormSubmissionAction,
): FormSubmissionState {
  switch (action.type) {
    case "submit_start": {
      if (state.status === "pending") return state;
      return {
        status: "pending",
        error: null,
        message: null,
        canRetry: false,
        attempts: state.attempts + 1,
      };
    }
    case "submit_success": {
      return {
        ...state,
        status: "success",
        error: null,
        message: action.message,
        canRetry: false,
      };
    }
    case "submit_error": {
      return {
        ...state,
        status: "error",
        error: action.error,
        message: null,
        canRetry: true,
      };
    }
    case "validation_error": {
      return {
        ...state,
        status: "error",
        error: action.error,
        message: null,
        canRetry: false,
      };
    }
    case "input_change": {
      if (state.status === "pending" || state.status === "idle") return state;
      return {
        ...state,
        status: "idle",
        error: null,
        message: null,
        canRetry: false,
      };
    }
    case "reset": {
      return createInitialSubmissionState();
    }
  }
}

export function validateQuickCapture(value: string): string | null {
  if (!value.trim()) {
    return "Enter a note title or thought before saving.";
  }
  return null;
}
