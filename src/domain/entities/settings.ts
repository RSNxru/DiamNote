export type ThemePreference = "light" | "dark" | "system";
export type TextSize = "small" | "medium" | "large";

export type AppSettings = {
  theme: ThemePreference;
  textSize: TextSize;
  showInfoPanel: boolean;
  initialView: "notes";
};

export const defaultSettings: AppSettings = {
  theme: "system",
  textSize: "medium",
  showInfoPanel: true,
  initialView: "notes",
};
