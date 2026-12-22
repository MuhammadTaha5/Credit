import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ThemeContext,
  type Accent,
  type Theme,
  type ThemeContextValue,
} from "./theme-context";

const THEME_STORAGE_KEY = "khadijas-theme";
const ACCENT_STORAGE_KEY = "khadijas-accent";

function getInitialTheme(): Theme {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "dark" || saved === "light" ? saved : "light";
}

function getInitialAccent(): Accent {
  const saved = localStorage.getItem(ACCENT_STORAGE_KEY);
  return saved === "blue" || saved === "emerald" || saved === "yellow" || saved === "rose"
    ? saved === "rose"
      ? "yellow"
      : saved
    : "blue";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [accent, setAccent] = useState<Accent>(getInitialAccent);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.accent = accent;

    localStorage.setItem(THEME_STORAGE_KEY, theme);
    localStorage.setItem(ACCENT_STORAGE_KEY, accent);
  }, [theme, accent]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      accent,
      setTheme,
      setAccent,
      toggleTheme: () =>
        setTheme((current) => (current === "light" ? "dark" : "light")),
    }),
    [theme, accent]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}
