import { useEffect, useRef, useState } from "react";
import { Check, Moon, Palette, Sun } from "lucide-react";
import { ACCENT_OPTIONS, useTheme } from "../context/theme-context";

export function MinimalThemeControl() {
  const { theme, accent, setTheme, setAccent } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div className="minimal-theme" ref={containerRef}>
      <button
        type="button"
        className={`minimal-theme-trigger ${open ? "active" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Theme settings"
        title="Theme preview"
      >
        <Palette size={15} />
        <span
          className="minimal-theme-dot"
          style={{
            backgroundColor:
              ACCENT_OPTIONS.find((item) => item.id === accent)?.color ||
              "#2563eb",
          }}
        />
      </button>

      {open && (
        <div className="minimal-theme-popover" role="dialog" aria-label="Theme preview">
          <div className="minimal-theme-section">
            <span className="minimal-theme-label">Theme</span>
            <div className="minimal-theme-modes">
              <button
                type="button"
                className={`minimal-mode-btn ${theme === "light" ? "selected" : ""}`}
                onClick={() => setTheme("light")}
              >
                <Sun size={14} />
                <span>Light</span>
              </button>
              <button
                type="button"
                className={`minimal-mode-btn ${theme === "dark" ? "selected" : ""}`}
                onClick={() => setTheme("dark")}
              >
                <Moon size={14} />
                <span>Dark</span>
              </button>
            </div>
          </div>

          <div className="minimal-theme-section">
            <span className="minimal-theme-label">Accent</span>
            <div className="minimal-accent-row">
              {ACCENT_OPTIONS.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`minimal-accent-btn ${
                    accent === item.id ? "selected" : ""
                  }`}
                  onClick={() => setAccent(item.id)}
                  aria-label={`Select ${item.label} accent`}
                  title={item.label}
                >
                  <span style={{ backgroundColor: item.color }} />
                  {accent === item.id && <Check size={12} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
