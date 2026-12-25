import type { AiModel } from "@/domain/entities/ai";

export type ThemePreference = "light" | "dark" | "system";
export type TextSize = "small" | "medium" | "large";
export type BrainStyle = "3d" | "flat";
export type InitialView = "notes" | "brain" | "courses";

export type AppSettings = {
  theme: ThemePreference;
  textSize: TextSize;
  showInfoPanel: boolean;
  initialView: InitialView;
  brainStyle: BrainStyle;
  aiModel: AiModel;
  aiConsent: boolean;
};

export const defaultSettings: AppSettings = {
  theme: "system",
  textSize: "medium",
  showInfoPanel: true,
  initialView: "notes",
  brainStyle: "3d",
  aiModel: "claude-opus-5-6",
  aiConsent: false,
};
