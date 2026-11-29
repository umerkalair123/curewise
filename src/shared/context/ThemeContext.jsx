import { createContext, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "curewise-theme";
const DARK_MODE_QUERY = "(prefers-color-scheme: dark)";

const ThemeContext = createContext({
  theme: "light",
  toggleTheme: () => {},
});

function getPreferredTheme() {
  if (typeof window === "undefined") return "light";

  const savedTheme = window.localStorage?.getItem(STORAGE_KEY);
  if (savedTheme === "light" || savedTheme === "dark") return savedTheme;

  return window.matchMedia?.(DARK_MODE_QUERY).matches ? "dark" : "light";
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getPreferredTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    window.localStorage?.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((currentTheme) => (currentTheme === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export { STORAGE_KEY as THEME_STORAGE_KEY };
