import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";

// The document is shared by independently hydrated islands.
function subscribe(update: () => void) {
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function currentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function setTheme(theme: Theme) {
  document.documentElement.classList.replace(currentTheme(), theme);
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // Keep the current tab usable when storage is blocked.
  }
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, currentTheme, () => undefined);
  return { theme, resolvedTheme: theme, setTheme };
}
