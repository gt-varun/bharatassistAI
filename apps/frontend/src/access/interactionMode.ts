import { useEffect, useState } from 'react';

export type InteractionMode = 'voice' | 'typing';

const STORAGE_KEY = 'bharatassist_interaction_mode';
const CHANGE_EVENT = 'bharatassist:interaction-mode-changed';
const OPEN_EVENT = 'bharatassist:open-interaction-mode';

export function getInteractionMode(): InteractionMode | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY);
    return value === 'voice' || value === 'typing' ? value : null;
  } catch {
    return null;
  }
}

export function setInteractionMode(mode: InteractionMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // The current app session can still use the selected route without storage.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: mode }));
}

export function requestInteractionModeChange(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_EVENT));
}

export function useInteractionMode(): InteractionMode | null {
  const [mode, setMode] = useState<InteractionMode | null>(getInteractionMode);

  useEffect(() => {
    const onModeChanged = (event: Event) => {
      const value = (event as CustomEvent).detail;
      if (value === 'voice' || value === 'typing') setMode(value);
    };
    window.addEventListener(CHANGE_EVENT, onModeChanged);
    return () => window.removeEventListener(CHANGE_EVENT, onModeChanged);
  }, []);

  return mode;
}

export function onInteractionModeRequested(handler: () => void): () => void {
  window.addEventListener(OPEN_EVENT, handler);
  return () => window.removeEventListener(OPEN_EVENT, handler);
}
