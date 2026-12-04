import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Lang } from "@/utils/currency";
import {
  resolveTheme,
  type AppearanceState,
  type RadiusChoice,
  type ThemeMode,
} from "@/lib/appearance";

/** Per-device preferences (this till / this phone), kept in localStorage. */
interface UiState extends AppearanceState {
  lang: Lang;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setPalette: (palette: string) => void;
  setCustomHues: (hues: { brandHue?: number; accentHue?: number }) => void;
  setRadius: (radius: RadiusChoice) => void;
  setLang: (lang: Lang) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      theme: "light",
      palette: "mediterranee",
      brandHue: 258,
      accentHue: 72,
      radius: "md",
      lang: "fr",
      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((s) => ({ theme: resolveTheme(s.theme) === "dark" ? "light" : "dark" })),
      setPalette: (palette) => set({ palette }),
      setCustomHues: (hues) => set({ ...hues, palette: "custom" }),
      setRadius: (radius) => set({ radius }),
      setLang: (lang) => set({ lang }),
    }),
    {
      name: "dragstore-ui",
      version: 2,
      // v1 only had { theme, lang }: keep them and take the defaults for the rest.
      migrate: (persisted) => persisted as UiState,
    },
  ),
);
