"use client";

import { Palette } from "lucide-react";
import { useRef } from "react";

import {
  densities,
  motions,
  themes,
  typographies,
  visualizations,
} from "./appearance-preferences";
import { useAppearancePreferences } from "./use-appearance-preferences";
import { useOsPrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";

const RADIO_LABEL_CLASS =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-border px-3 text-sm hover:bg-surface-elevated has-checked:border-accent has-checked:bg-accent/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2";

export function Appearance() {
  const dialog = useRef<HTMLDialogElement>(null);
  const {
    preferences,
    isDefault,
    setTheme,
    setDensity,
    setTypography,
    setVisualization,
    setMotion,
    resetAppearance,
  } = useAppearancePreferences();
  const osPrefersReducedMotion = useOsPrefersReducedMotion();

  return (
    <>
      <button
        type="button"
        aria-label="Appearance"
        aria-haspopup="dialog"
        className="group relative inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control p-2 text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary focus-visible:outline-2 lg:min-h-9 lg:min-w-9"
        onClick={() => {
          dialog.current?.showModal();
          dialog.current
            ?.querySelector<HTMLInputElement>('input[name="theme"]:checked')
            ?.focus();
        }}
      >
        <Palette size={18} />
        <span
          aria-hidden="true"
          className="absolute left-0 top-full z-50 hidden rounded-control border border-border bg-surface-elevated px-2 py-1 text-xs text-ink-primary group-hover:block group-focus-visible:block"
        >
          Appearance
        </span>
      </button>
      <dialog
        ref={dialog}
        onKeyDown={(event) => event.stopPropagation()}
        aria-labelledby="appearance-title"
        className="m-auto max-h-[90dvh] w-[min(25rem,92vw)] overflow-y-auto rounded-card border border-border bg-surface p-4 text-ink-primary shadow-xl backdrop:bg-black/40"
      >
        <h2 id="appearance-title" className="text-lg font-semibold">
          Appearance
        </h2>

        <fieldset className="mt-3 grid grid-cols-2 gap-2">
          <legend className="mb-1.5 text-sm text-ink-secondary">Theme</legend>
          {themes.map((name) => (
            <label key={name} className={RADIO_LABEL_CLASS}>
              <input
                type="radio"
                name="theme"
                checked={preferences.theme === name}
                className="accent-accent"
                onChange={() => setTheme(name)}
              />
              {name}
            </label>
          ))}
        </fieldset>

        <fieldset className="mt-3 grid grid-cols-2 gap-2">
          <legend className="mb-1.5 text-sm text-ink-secondary">
            List density
          </legend>
          {densities.map((option) => (
            <label key={option} className={RADIO_LABEL_CLASS}>
              <input
                type="radio"
                name="density"
                checked={preferences.density === option}
                className="accent-accent"
                onChange={() => setDensity(option)}
              />
              {option}
            </label>
          ))}
        </fieldset>

        <fieldset className="mt-3 grid grid-cols-2 gap-2">
          <legend className="mb-1.5 text-sm text-ink-secondary">
            Typography
          </legend>
          {typographies.map((option) => (
            <label key={option} className={RADIO_LABEL_CLASS}>
              <input
                type="radio"
                name="typography"
                checked={preferences.typography === option}
                className="accent-accent"
                onChange={() => setTypography(option)}
              />
              {option}
            </label>
          ))}
        </fieldset>

        <fieldset className="mt-3 grid grid-cols-2 gap-2">
          <legend className="mb-1.5 text-sm text-ink-secondary">
            Visualization
          </legend>
          {visualizations.map((option) => (
            <label key={option} className={RADIO_LABEL_CLASS}>
              <input
                type="radio"
                name="visualization"
                checked={preferences.visualization === option}
                className="accent-accent"
                onChange={() => setVisualization(option)}
              />
              {option}
            </label>
          ))}
        </fieldset>

        <fieldset className="mt-3 grid grid-cols-3 gap-2">
          <legend className="mb-1.5 text-sm text-ink-secondary">Motion</legend>
          {motions.map((option) => (
            <label key={option} className={RADIO_LABEL_CLASS}>
              <input
                type="radio"
                name="motion"
                checked={preferences.motion === option}
                className="accent-accent"
                onChange={() => setMotion(option)}
              />
              {option}
            </label>
          ))}
          {osPrefersReducedMotion ? (
            <p className="col-span-3 text-xs text-ink-secondary">
              Device reduced-motion setting is active, so travel and stroke animations stay off.
            </p>
          ) : null}
        </fieldset>

        <p id="reset-reason" className="mt-3 text-xs text-ink-secondary">
          {isDefault
            ? "Default appearance is already active."
            : "Reset restores Dark, Compact and standard defaults without touching study history."}
        </p>
        <form
          method="dialog"
          className="mt-2 flex items-center justify-between gap-2 text-sm"
        >
          <button
            type="button"
            aria-describedby="reset-reason"
            disabled={isDefault}
            onClick={resetAppearance}
            className="min-h-11 rounded-control px-2 py-2 text-accent disabled:cursor-not-allowed disabled:text-ink-secondary disabled:opacity-75"
          >
            Reset appearance
          </button>
          <button className="min-h-11 rounded-control bg-primary px-4 py-2 font-medium text-canvas">
            Done
          </button>
        </form>
      </dialog>
    </>
  );
}
