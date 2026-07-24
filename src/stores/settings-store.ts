import { create } from "zustand";
import { defaultSettings, type AppSettings } from "@/domain/entities/settings";
import { errorMessage } from "@/domain/errors/domain-error";
import { settingsRepository } from "@/lib/repositories";

type SettingsState = {
  settings: AppSettings;
  loaded: boolean;
  error: string | null;
  load: () => Promise<void>;
  update: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => Promise<void>;
  clearError: () => void;
};

const applyVisualSettings = (settings: AppSettings) => {
  const dark =
    settings.theme === "dark" ||
    (settings.theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.dataset.textSize = settings.textSize;
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: defaultSettings,
  loaded: false,
  error: null,
  load: async () => {
    try {
      const saved =
        await settingsRepository.get<Partial<AppSettings>>("appearance");
      const settings = {
        ...defaultSettings,
        ...saved,
        initialView: "notes" as const,
      };
      applyVisualSettings(settings);
      set({ settings, loaded: true, error: null });
    } catch {
      applyVisualSettings(defaultSettings);
      set({ settings: defaultSettings, loaded: true });
    }
  },
  update: async (key, value) => {
    const previous = get().settings;
    const settings = { ...previous, [key]: value };
    applyVisualSettings(settings);
    set({ settings, error: null });
    try {
      await settingsRepository.set("appearance", settings);
    } catch (error) {
      applyVisualSettings(previous);
      set({ settings: previous, error: errorMessage(error) });
    }
  },
  clearError: () => set({ error: null }),
}));
