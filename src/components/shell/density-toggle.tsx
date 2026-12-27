"use client";

import { densities } from "./appearance-preferences";
import { useAppearancePreferences } from "./use-appearance-preferences";
import { cn } from "@/lib/utils";

interface DensityToggleProps {
  testIdPrefix?: string;
  className?: string;
}

export function DensityToggle({
  testIdPrefix = "list-density",
  className,
}: DensityToggleProps) {
  const { preferences, setDensity } = useAppearancePreferences();

  return (
    <div
      role="group"
      aria-label="List density"
      data-testid={`${testIdPrefix}-toggle`}
      className={cn(
        "inline-flex items-center rounded-control border border-border bg-canvas p-0.5",
        className,
      )}
    >
      {densities.map((option) => {
        const active = preferences.density === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            data-testid={`${testIdPrefix}-${option.toLowerCase()}`}
            onClick={() => setDensity(option)}
            className={cn(
              "min-h-11 cursor-pointer rounded-[4px] px-2.5 text-[11px] font-medium transition-colors duration-[180ms] ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink-primary md:min-h-6 md:px-2",
              active
                ? "bg-surface-elevated text-ink-primary"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
