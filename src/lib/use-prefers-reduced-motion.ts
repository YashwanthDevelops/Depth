"use client";

import { useSyncExternalStore } from "react";
import {
  readAppearanceFromDataset,
  resolveEffectiveMotion,
} from "@/components/shell/appearance-preferences";
import { APPEARANCE_CHANGE_EVENT } from "@/components/shell/use-appearance-preferences";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeToOsReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  mediaQuery.addEventListener("change", onStoreChange);
  return () => {
    mediaQuery.removeEventListener("change", onStoreChange);
  };
}

function subscribeToEffectiveReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const unsubscribeOs = subscribeToOsReducedMotion(onStoreChange);
  window.addEventListener(APPEARANCE_CHANGE_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    unsubscribeOs();
    window.removeEventListener(APPEARANCE_CHANGE_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function getOsReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getEffectiveReducedMotionSnapshot(): boolean {
  const osReduced = getOsReducedMotionSnapshot();
  if (typeof document === "undefined") {
    return osReduced;
  }
  const { motion } = readAppearanceFromDataset(document.documentElement.dataset);
  return resolveEffectiveMotion(motion, osReduced) === "reduced";
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function useOsPrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToOsReducedMotion,
    getOsReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToEffectiveReducedMotion,
    getEffectiveReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
}
