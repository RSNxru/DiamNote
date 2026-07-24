import type { TextSize, ThemePreference } from "@/domain/entities/settings";
import { Modal } from "@/components/common/Modal";
import { useSettingsStore } from "@/stores/settings-store";

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const settings = useSettingsStore((state) => state.settings);
  const update = useSettingsStore((state) => state.update);
  return (
    <Modal title="Configuración" onClose={onClose}>
      <div className="settings-form">
        <label>
          Tema
          <select
            value={settings.theme}
            onChange={(event) =>
              void update("theme", event.target.value as ThemePreference)
            }
          >
            <option value="system">Usar el sistema</option>
            <option value="light">Claro</option>
            <option value="dark">Oscuro</option>
          </select>
        </label>
        <label>
          Tamaño de texto
          <select
            value={settings.textSize}
            onChange={(event) =>
              void update("textSize", event.target.value as TextSize)
            }
          >
            <option value="small">Pequeño</option>
            <option value="medium">Mediano</option>
            <option value="large">Grande</option>
          </select>
        </label>
        <label className="toggle-row">
          <span>
            <strong>Panel de información</strong>
            <small>Muestra metadatos y ubicación de la nota.</small>
          </span>
          <input
            type="checkbox"
            checked={settings.showInfoPanel}
            onChange={(event) =>
              void update("showInfoPanel", event.target.checked)
            }
          />
        </label>
        <label>
          Vista inicial
          <select value="notes" disabled>
            <option value="notes">Mis notas</option>
            <option value="brain">Mi cerebro — Fase 1B</option>
          </select>
          <small>
            “Mi cerebro” se habilitará cuando su fase sea implementada y
            verificada.
          </small>
        </label>
      </div>
    </Modal>
  );
}
