import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { FormSubmissionState } from "@/lib/forms/submission";

const inputVariants = cva(
  "w-full min-w-0 rounded-control text-xs text-ink-primary placeholder:text-ink-secondary/65 transition-[background-color,border-color,box-shadow] duration-[110ms] ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-status-critical",
  {
    variants: {
      variant: {
        outlined: "border border-border bg-surface px-2.5 py-1.5 hover:border-ink-secondary/60",
        filled:
          "border border-transparent bg-surface-elevated px-2.5 py-1.5 hover:border-border focus-visible:border-border",
      },
      controlSize: {
        sm: "h-8 text-xs",
        default: "h-9 text-sm",
      },
    },
    defaultVariants: {
      variant: "outlined",
      controlSize: "sm",
    },
  },
);

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size">,
    VariantProps<typeof inputVariants> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, variant, controlSize, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(inputVariants({ variant, controlSize }), className)}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "w-full min-w-0 rounded-control border border-border bg-surface px-2.5 py-2 text-xs text-ink-primary placeholder:text-ink-secondary/65 transition-[background-color,border-color] duration-[110ms] ease-out motion-reduce:transition-none hover:border-ink-secondary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-status-critical",
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        "h-8 w-full min-w-0 rounded-control border border-border bg-surface px-2.5 text-xs text-ink-primary transition-[background-color,border-color] duration-[110ms] ease-out motion-reduce:transition-none hover:border-ink-secondary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-status-critical",
        className,
      )}
      {...props}
    />
  ),
);
Select.displayName = "Select";

export interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  className?: string;
  children: (fieldProps: {
    id: string;
    "aria-invalid": boolean | undefined;
    "aria-describedby": string | undefined;
  }) => React.ReactNode;
}

export function FormField({
  id,
  label,
  hint,
  error,
  className,
  children,
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("space-y-1", className)}>
      <label htmlFor={id} className="block text-[11px] font-medium text-ink-secondary">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
      })}
      {hint && !error && (
        <p id={hintId} className="text-[11px] text-ink-secondary">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1.5 text-[11px] text-status-critical"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export interface FormStatusProps {
  state: FormSubmissionState;
  pendingLabel?: string;
  onRetry?: () => void;
  className?: string;
  testIdPrefix?: string;
}

export function FormStatus({
  state,
  pendingLabel = "Saving…",
  onRetry,
  className,
  testIdPrefix = "form",
}: FormStatusProps) {
  if (state.status === "idle") return null;

  if (state.status === "pending") {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid={`${testIdPrefix}-status-pending`}
        className={cn(
          "flex items-center gap-1.5 rounded-control border border-border bg-surface-elevated px-2.5 py-1.5 text-[11px] text-ink-secondary",
          className,
        )}
      >
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <span>{pendingLabel}</span>
      </div>
    );
  }

  if (state.status === "error" && state.canRetry) {
    return (
      <div
        role="alert"
        data-testid={`${testIdPrefix}-status-error`}
        className={cn(
          "flex items-center justify-between gap-2 rounded-control border border-status-critical/45 bg-status-critical/10 px-2.5 py-1.5 text-[11px] text-status-critical",
          className,
        )}
      >
        <span className="flex items-start gap-1.5">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{state.error}</span>
        </span>
        {onRetry && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            data-testid={`${testIdPrefix}-retry-button`}
            onClick={onRetry}
            className="h-6 shrink-0 px-2 text-[11px]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Retry
          </Button>
        )}
      </div>
    );
  }

  if (state.status === "success" && state.message) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid={`${testIdPrefix}-status-success`}
        className={cn(
          "flex items-center gap-1.5 rounded-control border border-success/45 bg-success/12 px-2.5 py-1.5 text-[11px] text-success",
          className,
        )}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{state.message}</span>
      </div>
    );
  }

  return null;
}
