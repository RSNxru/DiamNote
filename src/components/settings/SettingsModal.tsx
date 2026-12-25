import { useEffect, useState } from "react";
import {
  DatabaseBackup,
  FolderInput,
  FolderOpen,
  Palette,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { AiKeyForm } from "@/components/ai/AiKeyForm";
import { Modal } from "@/components/common/Modal";
import { aiModels, type AiModel } from "@/domain/entities/ai";
import type {
  InitialView,
  TextSize,
  ThemePreference,
} from "@/domain/entities/settings";
import type { BackupOverview } from "@/domain/entities/vault";
import { formatBytes, formatDate, plural } from "@/lib/format";
import { vaultRepository } from "@/lib/repositories";
import { useNotesStore } from "@/stores/notes-store";
import { useSettingsStore } from "@/stores/settings-store";
import { savePending, useUiStore } from "@/stores/ui-store";

function Appearance() {
  const settings = useSettingsStore((state) => state.settings);
  const update = useSettingsStore((state) => state.update);
  return (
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
      <label>
        Al abrir Diamnote
        <select
          value={settings.initialView}
          onChange={(event) =>
            void update("initialView", event.target.value as InitialView)
          }
        >
          <option value="notes">Mis notas</option>
          <option value="brain">Mi cerebro</option>
          <option value="courses">Mis cursos</option>
        </select>
      </label>
    </div>
  );
}

function AiSettings() {
  const model = useSettingsStore((state) => state.settings.aiModel);
  const update = useSettingsStore((state) => state.update);
  return (
    <div className="settings-form">
      <AiKeyForm />
      <label>
        Modelo
        <select
          value={model}
          onChange={(event) =>
            void update("aiModel", event.target.value as AiModel)
          }
        >
          {aiModels.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <small>
          La clave queda en el Administrador de credenciales de Windows, nunca
          dentro de tus notas ni en las copias de seguridad.
        </small>
      </label>
    </div>
  );
}

/** Ejecuta una tarea larga, muestra su resultado y vuelve a cargar la biblioteca. */
const useTask = () => {
  const [isWorking, setIsWorking] = useState(false);
  const run = async (task: () => Promise<string | null>) => {
    const { report, notify, refresh, indexPendingPdfs } =
      useNotesStore.getState();
    if (!(await savePending())) return;
    setIsWorking(true);
    try {
      const notice = await task();
      if (notice) {
        await refresh();
        notify(notice);
        void indexPendingPdfs();
      }
    } catch (error) {
      report(error);
    } finally {
      setIsWorking(false);
    }
  };
  return { isWorking, run };
};

function Backups() {
  const [overview, setOverview] = useState<BackupOverview | null>(null);
  const [restoring, setRestoring] = useState<string | null | undefined>();
  const { isWorking, run } = useTask();
  const { report } = useNotesStore.getState();

  useEffect(() => {
    void vaultRepository.backups().then(setOverview).catch(report);
  }, [report]);

  if (restoring !== undefined)
    return (
      <div className="settings-form">
        <p>
          Tus notas, cursos y archivos volverán a como estaban en{" "}
          <strong>{restoring ?? "la copia que elijas"}</strong>. Antes de
          cambiarlos, Diamnote guarda otra copia de lo que tienes ahora.
        </p>
        <div className="flex gap-2">
          <button
            className="primary-button"
            type="button"
            disabled={isWorking}
            onClick={() =>
              void run(async () => {
                if (!(await vaultRepository.restoreBackup(restoring)))
                  return null;
                useUiStore.setState({
                  selectedNoteId: null,
                  selectedCourseId: null,
                  filter: { kind: "all" },
                });
                setOverview(await vaultRepository.backups());
                return "Copia restaurada.";
              }).then(() => setRestoring(undefined))
            }
          >
            <RotateCcw size={16} /> {isWorking ? "Restaurando…" : "Restaurar"}
          </button>
          <button
            className="ghost-button"
            type="button"
            disabled={isWorking}
            onClick={() => setRestoring(undefined)}
          >
            Cancelar
          </button>
        </div>
      </div>
    );

  return (
    <div className="settings-form">
      <p>
        Diamnote guarda una copia completa cada día que lo usas y conserva las
        últimas 10 automáticas.
      </p>
      <div className="setting-block">
        <strong>Dónde se guardan</strong>
        <code>{overview?.directory ?? "…"}</code>
        <small>
          Si eliges una carpeta de Google Drive, OneDrive o un disco externo,
          tus notas también quedan a salvo si falla este equipo.
        </small>
        <div className="flex flex-wrap gap-2">
          <button
            className="secondary-button"
            type="button"
            onClick={() =>
              void vaultRepository
                .chooseBackupFolder(false)
                .then(setOverview)
                .catch(report)
            }
          >
            <FolderOpen size={16} /> Cambiar carpeta
          </button>
          {overview && !overview.isDefault && (
            <button
              className="ghost-button"
              type="button"
              onClick={() =>
                void vaultRepository
                  .chooseBackupFolder(true)
                  .then(setOverview)
                  .catch(report)
              }
            >
              Usar la predeterminada
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          className="primary-button"
          type="button"
          disabled={isWorking}
          onClick={() =>
            void run(async () => {
              await vaultRepository.createBackup();
              setOverview(await vaultRepository.backups());
              return "Copia creada.";
            })
          }
        >
          <DatabaseBackup size={16} />{" "}
          {isWorking ? "Copiando…" : "Crear copia ahora"}
        </button>
        <button
          className="secondary-button"
          type="button"
          onClick={() => setRestoring(null)}
        >
          Restaurar otro archivo…
        </button>
      </div>
      {overview && overview.backups.length > 0 && (
        <ul className="backup-list">
          {overview.backups.map((backup) => (
            <li key={backup.fileName}>
              <span>
                <strong>{formatDate(backup.createdAt)}</strong>
                <small>
                  {backup.fileName.startsWith("diamnote-auto-")
                    ? "Automática"
                    : "Manual"}{" "}
                  · {formatBytes(backup.size)}
                </small>
              </span>
              <button
                className="ghost-button"
                type="button"
                onClick={() => setRestoring(backup.fileName)}
              >
                Restaurar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Data() {
  const { isWorking, run } = useTask();
  const { report } = useNotesStore.getState();
  return (
    <div className="settings-form">
      <div className="setting-block">
        <strong>Importar desde Obsidian o una carpeta Markdown</strong>
        <small>
          Copia las notas, carpetas, enlaces e imágenes. La carpeta original no
          se modifica.
        </small>
        <button
          className="secondary-button"
          type="button"
          disabled={isWorking}
          onClick={() =>
            void run(async () => {
              const report = await vaultRepository.importFolder();
              if (!report) return null;
              const parts = [
                `Se importaron ${plural(report.notes, "nota", "notas")} y ${plural(report.files, "archivo", "archivos")}`,
              ];
              if (report.skipped)
                parts.push(
                  `${plural(report.skipped, "nota ya estaba", "notas ya estaban")}`,
                );
              if (report.failed.length)
                parts.push(
                  `no se pudo leer: ${report.failed.slice(0, 5).join(", ")}`,
                );
              return `${parts.join("; ")}.`;
            })
          }
        >
          <FolderInput size={16} />{" "}
          {isWorking ? "Trabajando…" : "Elegir carpeta…"}
        </button>
      </div>
      <div className="setting-block">
        <strong>Tus notas son archivos</strong>
        <small>
          Puedes abrirlas o editarlas con otro programa. Al volver, sincroniza
          para que Diamnote lea los cambios; también lo hace al abrirse.
        </small>
        <div className="flex flex-wrap gap-2">
          <button
            className="secondary-button"
            type="button"
            onClick={() => void vaultRepository.reveal().catch(report)}
          >
            <FolderOpen size={16} /> Abrir la carpeta
          </button>
          <button
            className="secondary-button"
            type="button"
            disabled={isWorking}
            onClick={() =>
              void run(async () => {
                const { added, updated, restored, files } =
                  await vaultRepository.sync();
                return added + updated + restored + files
                  ? `Sincronizado: ${added} nuevas, ${updated} actualizadas, ${restored} recuperadas y ${plural(files, "archivo", "archivos")}.`
                  : "Todo estaba al día.";
              })
            }
          >
            <RefreshCw size={16} /> Sincronizar
          </button>
        </div>
      </div>
    </div>
  );
}

const sections = [
  { id: "appearance", label: "Apariencia", icon: Palette, view: Appearance },
  { id: "ai", label: "IA", icon: Sparkles, view: AiSettings },
  { id: "backups", label: "Copias", icon: DatabaseBackup, view: Backups },
  { id: "data", label: "Mis datos", icon: FolderInput, view: Data },
] as const;

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] =
    useState<(typeof sections)[number]["id"]>("appearance");
  const section = sections.find(({ id }) => id === selected) ?? sections[0];
  const View = section.view;
  return (
    <Modal title="Configuración" onClose={onClose} wide>
      <div className="settings-layout">
        <nav aria-label="Secciones de configuración">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={id === selected ? "active" : ""}
              aria-current={id === selected}
              onClick={() => setSelected(id)}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </nav>
        <View />
      </div>
    </Modal>
  );
}
