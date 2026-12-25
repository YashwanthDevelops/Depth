"use client";

import { AlertCircle, RefreshCw, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AppErrorProps {
  error: unknown;
  reset: () => void;
  retry?: () => void;
}

export default function AppError({ reset, retry }: AppErrorProps) {
  const handleRecover = () => {
    if (typeof retry === "function") {
      retry();
      return;
    }
    reset();
  };

  return (
    <div
      role="alert"
      data-testid="app-error-recovery"
      className="flex h-screen w-screen items-center justify-center bg-canvas px-4 text-ink-primary"
    >
      <div className="w-full max-w-md rounded-card border border-border bg-surface p-6">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-ink-secondary">
          <AlertCircle className="h-4 w-4 text-ink-primary" aria-hidden="true" />
          <span>Workspace interrupted</span>
        </div>
        <h1 className="mt-2.5 text-base font-semibold tracking-tight text-ink-primary">
          Depth could not render this view
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
          Your saved practice attempts remain stored locally in this browser.
          Retry rendering the workspace or reload the page.
        </p>

        <div className="mt-5 flex items-center gap-2">
          <Button
            data-testid="app-error-retry"
            onClick={handleRecover}
            className="flex-1"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Try again</span>
          </Button>
          <Button
            variant="secondary"
            data-testid="app-error-reload"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reload</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
