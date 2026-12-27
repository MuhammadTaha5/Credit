import { createContext, useContext } from "react";

export type Theme = "light" | "dark";
export type Accent = "blue" | "emerald" | "yellow";

export const ACCENT_OPTIONS: { id: Accent; label: string; color: string }[] = [
  { id: "blue", label: "Blue", color: "#2563eb" },
  { id: "emerald", label: "Emerald", color: "#059669" },
  { id: "yellow", label: "Yellow", color: "#F5C204" },
];

export interface ThemeContextValue {
  theme: Theme;
  accent: Accent;
  setTheme: (theme: Theme) => void;
  setAccent: (accent: Accent) => void;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | undefined>(
  undefined
);

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider.");
  }
  return context;
}
