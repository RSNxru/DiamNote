import type { SettingsRepository } from "@/domain/repositories/settings-repository";
import { invokeNative } from "@/infrastructure/tauri/invoke";

export class TauriSettingsRepository implements SettingsRepository {
  get<T>(key: string): Promise<T | null> {
    return invokeNative<T | null>("get_setting", { key });
  }

  set<T>(key: string, value: T): Promise<void> {
    return invokeNative("set_setting", { key, value });
  }
}
