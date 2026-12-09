import { useTheme } from '../theme.ts';

/** Switches between the dark and the light theme; the label names what a click does. */
export function ThemeToggle() {
  const [theme, toggle] = useTheme();
  return (
    <button type="button" className="theme-toggle" onClick={toggle}>
      {theme === 'dark' ? 'Light mode' : 'Dark mode'}
    </button>
  );
}
