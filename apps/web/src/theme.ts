import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

// index.html sets the first theme before the page paints and repeats this key.
const STORAGE_KEY = 'dropvault-theme';
const LIGHT_QUERY = '(prefers-color-scheme: light)';

const isTheme = (value: unknown): value is Theme =>
  value === 'light' || value === 'dark';

/** The theme the player picked, or null. Blocked storage (private mode) means no saved pick. */
function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

function appliedTheme(): Theme {
  const applied = document.documentElement.dataset.theme;
  if (isTheme(applied)) return applied;
  return window.matchMedia(LIGHT_QUERY).matches ? 'light' : 'dark';
}

/** The current theme, a function that flips it and remembers the pick. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(appliedTheme);

  // Until the player picks, the operating system decides, also when it changes.
  useEffect(() => {
    const query = window.matchMedia(LIGHT_QUERY);
    const follow = () => {
      if (savedTheme()) return;
      const next = query.matches ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      setTheme(next);
    };
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, []);

  const toggle = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The switch still works for this visit; it is just not remembered.
    }
    setTheme(next);
  }, [theme]);

  return [theme, toggle];
}
