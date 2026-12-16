import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import {
  normalizeStoredTheme,
  THEME_STORAGE_KEY,
  ThemeProvider,
  useTheme,
} from "./theme-provider";

function ThemeProbe() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <button type="button" onClick={() => setTheme("dark")}>
        set-dark
      </button>
      <button type="button" onClick={() => setTheme("system")}>
        set-system
      </button>
    </div>
  );
}

describe("ThemeProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("migrates legacy theme keys to light/dark/system", () => {
    expect(normalizeStoredTheme("classic")).toBe("light");
    expect(normalizeStoredTheme("clean")).toBe("light");
    expect(normalizeStoredTheme("neon")).toBe("dark");
    expect(normalizeStoredTheme("tundra")).toBe("dark");
    expect(normalizeStoredTheme("auto")).toBe("system");
    expect(normalizeStoredTheme(null)).toBe("system");
  });

  it("reads legacy tundra from localStorage as dark and persists updates", async () => {
    localStorage.setItem(THEME_STORAGE_KEY, "tundra");
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    await userEvent.click(screen.getByText("set-system"));
    expect(screen.getByTestId("theme")).toHaveTextContent("system");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });
});
