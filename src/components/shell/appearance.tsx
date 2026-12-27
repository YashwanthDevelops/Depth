"use client";

import { Palette } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

import { themeKey, themes } from "./themes";

type Theme = (typeof themes)[number];

export function Appearance() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [theme, setTheme] = useState<Theme>("Dark");

  useLayoutEffect(() => {
    setTheme(themes.find(name => name === document.documentElement.dataset.theme) ?? "Dark");
  }, []);

  function apply(name: Theme) {
    document.documentElement.dataset.theme = name;
    setTheme(name);
    try {
      if (name === "Dark") localStorage.removeItem(themeKey);
      else localStorage.setItem(themeKey, name);
    } catch {
      // Keep the preview available when browser storage is blocked.
    }
  }

  return (
    <>
      <button type="button" aria-label="Appearance" aria-haspopup="dialog"
        className="group relative shrink-0 rounded-control p-2 text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary focus-visible:outline-2"
        onClick={() => {
          dialog.current?.showModal();
          dialog.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
        }}>
        <Palette size={18} />
        <span aria-hidden="true" className="absolute left-0 top-full z-50 hidden rounded-control border border-border bg-surface-elevated px-2 py-1 text-xs text-ink-primary group-hover:block group-focus-visible:block">
          Appearance
        </span>
      </button>
      <dialog ref={dialog} onKeyDown={event => event.stopPropagation()} aria-labelledby="appearance-title"
        className="m-auto w-[min(24rem,92vw)] rounded-card border border-border bg-surface p-5 text-ink-primary shadow-xl backdrop:bg-black/40">
        <h2 id="appearance-title" className="text-lg font-semibold">Appearance</h2>
        <fieldset className="mt-4 grid grid-cols-2 gap-2">
          <legend className="mb-2 text-sm text-ink-secondary">Theme</legend>
          {themes.map(name => (
            <label key={name} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-control border border-border px-3 text-sm hover:bg-surface-elevated has-checked:border-accent has-checked:bg-accent/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
              <input type="radio" name="theme" checked={theme === name}
                className="accent-accent" onChange={() => apply(name)} />
              {name}
            </label>
          ))}
        </fieldset>
        <p id="reset-reason" className="mt-4 text-xs text-ink-secondary">
          {theme === "Dark" ? "Dark is already the default." : "Reset restores Dark and keeps study history."}
        </p>
        <form method="dialog" className="mt-2 flex items-center justify-between text-sm">
          <button type="button" aria-describedby="reset-reason" disabled={theme === "Dark"} onClick={() => apply("Dark")}
            className="rounded-control py-2 text-accent disabled:cursor-not-allowed disabled:text-ink-secondary disabled:opacity-75">
            Reset appearance
          </button>
          <button className="rounded-control bg-primary px-4 py-2 font-medium text-canvas">Done</button>
        </form>
      </dialog>
    </>
  );
}
