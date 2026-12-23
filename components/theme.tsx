"use client";
import { useEffect, useState } from "react";
import { Moon, Sun, Monitor, ChevronDown } from "lucide-react";

export function Theme() {
  const [theme, setTheme] = useState("system");
  useEffect(() => {
    const sync = () =>
      setTheme(document.documentElement.dataset.theme || "system");
    sync();
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== "twiggy-theme") return;
      document.documentElement.dataset.theme =
        e.newValue === "dark" || e.newValue === "light" ? e.newValue : "system";
      sync();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <div className="theme-choice" title={"Theme · " + theme}>
      <Icon size={17} aria-hidden />
      <ChevronDown size={13} aria-hidden />
      <select
        aria-label="Theme"
        value={theme}
        onChange={(e) => {
          const value = e.target.value;
          document.documentElement.dataset.theme = value;
          setTheme(value);
          try {
            localStorage.setItem("twiggy-theme", value);
          } catch {
            /* Private mode keeps this tab's preference. */
          }
        }}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
