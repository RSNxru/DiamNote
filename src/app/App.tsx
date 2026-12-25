import { lazy, Suspense, useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  CalendarDays,
  FilePlus2,
  GraduationCap,
  Menu,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { AiPanel } from "@/components/ai/AiPanel";
import { DiamondLogo } from "@/components/common/DiamondLogo";
import { Modal } from "@/components/common/Modal";
import { CoursesView } from "@/components/courses/CoursesView";
import { AttachmentViewer } from "@/components/files/AttachmentViewer";
import { FilesView } from "@/components/files/FilesView";
import { CommandPalette } from "@/components/navigation/CommandPalette";
import {
  FolderModal,
  type FolderDialog,
} from "@/components/navigation/FolderModal";
import { MobileNavigation } from "@/components/navigation/MobileNavigation";
import { KnowledgeAreas, Sidebar } from "@/components/navigation/Sidebar";
import { NoteInfo } from "@/components/notes/NoteInfo";
import { NoteList } from "@/components/notes/NoteList";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { plural } from "@/lib/format";
import { isTauri } from "@tauri-apps/api/core";
import { vaultRepository } from "@/lib/repositories";
import { useNotesStore } from "@/stores/notes-store";
import { useSettingsStore } from "@/stores/settings-store";
import { savePending, useUiStore } from "@/stores/ui-store";

const NoteEditor = lazy(async () => ({
  default: (await import("@/components/editor/NoteEditor")).NoteEditor,
}));
const BrainView = lazy(async () => ({
  default: (await import("@/components/brain/BrainView")).BrainView,
}));

const start = async () => {
  const notes = useNotesStore.getState();
  let notice: string | null = null;
  try {
    const { recovered, sync } = await vaultRepository.initialize();
    const changes = sync.added + sync.updated + sync.restored;
    if (recovered)
      notice =
        "El índice estaba dañado y se reconstruyó desde tus archivos. Tus notas están completas.";
    else if (changes)
      notice = `Se leyeron ${plural(changes, "cambio hecho", "cambios hechos")} fuera de Diamnote.`;
  } catch (error) {
    notes.report(error);
  }
  await Promise.all([notes.refresh(), useSettingsStore.getState().load()]);
  if (notice) notes.notify(notice);
  void useUiStore
    .getState()
    .setView(useSettingsStore.getState().settings.initialView);
  void useNotesStore.getState().indexPendingPdfs();
};

function Welcome() {
  const hasNotes = useNotesStore((state) => state.notes.length > 0);
  const isTrash = useUiStore((state) => state.filter.kind === "trash");
  const { newNote, openDaily, setView, setFilter } = useUiStore.getState();
  return (
    <section className="welcome-panel">
      <span className="welcome-gem">
        <Sparkles size={29} />
      </span>
      <h2>
        {hasNotes
          ? "¿Qué vamos a aprender hoy?"
          : "Construye tu cerebro digital."}
      </h2>
      <p>
        {hasNotes
          ? "Abre una nota de la lista, o empieza algo nuevo. Con [[ conectas una nota con otra."
          : "Escribe una nota y conéctala con otras usando [[. Tus ideas se van uniendo solas en el mapa."}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        {isTrash ? (
          <button
            className="secondary-button"
            type="button"
            onClick={() => void setFilter({ kind: "all" })}
          >
            Volver a mis notas
          </button>
        ) : (
          <>
            <button
              className="primary-button"
              type="button"
              onClick={() => void newNote()}
            >
              <FilePlus2 size={17} />{" "}
              {hasNotes ? "Nueva nota" : "Crear mi primera nota"}
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void openDaily()}
            >
              <CalendarDays size={17} /> Nota de hoy
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void setView("courses")}
            >
              <GraduationCap size={17} /> Mis cursos
            </button>
          </>
        )}
      </div>
    </section>
  );
}

export function App() {
  const notes = useNotesStore((state) => state.notes);
  const notesError = useNotesStore((state) => state.error);
  const notice = useNotesStore((state) => state.notice);
  const settings = useSettingsStore((state) => state.settings);
  const settingsError = useSettingsStore((state) => state.error);
  const updateSetting = useSettingsStore((state) => state.update);
  const view = useUiStore((state) => state.view);
  const selectedNoteId = useUiStore((state) => state.selectedNoteId);
  const editorMode = useUiStore((state) => state.editorMode);
  const viewer = useUiStore((state) => state.viewer);
  const paletteOpen = useUiStore((state) => state.paletteOpen);
  const aiOpen = useUiStore((state) => state.aiOpen);
  const { setPaletteOpen, setEditorMode, openNote, newNote } =
    useUiStore.getState();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [areasOpen, setAreasOpen] = useState(false);
  const [folderDialog, setFolderDialog] = useState<FolderDialog | null>(null);
  const note =
    view === "notes"
      ? notes.find((candidate) => candidate.id === selectedNoteId)
      : undefined;
  const error = notesError ?? settingsError;

  useEffect(() => {
    void start();
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applySystemTheme = () => {
      if (settings.theme === "system")
        document.documentElement.classList.toggle("dark", media.matches);
    };
    media.addEventListener("change", applySystemTheme);
    return () => media.removeEventListener("change", applySystemTheme);
  }, [settings.theme]);

  useEffect(() => {
    if (!isTauri()) return;
    // Al cerrar la ventana se guarda antes lo último que se escribió.
    const unlisten = getCurrentWindow().onCloseRequested(async (event) => {
      if (!(await savePending())) event.preventDefault();
    });
    return () => void unlisten.then((stop) => stop());
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey)
        return;
      const ui = useUiStore.getState();
      const shortcuts: Record<string, () => void> = {
        k: () => ui.setPaletteOpen(!ui.paletteOpen),
        n: () =>
          void ui.newNote(
            ui.filter.kind === "folder"
              ? { folderId: ui.filter.folderId }
              : undefined,
          ),
        j: () => ui.setAiOpen(!ui.aiOpen),
      };
      const action = shortcuts[event.key.toLowerCase()];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => useNotesStore.getState().notify(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Una carpeta o etiqueta elegida en el menú móvil muestra sus notas al tiro.
  const filter = useUiStore((state) => state.filter);
  useEffect(() => setAreasOpen(false), [filter, selectedNoteId]);

  return (
    <div className={`app-shell ${aiOpen ? "has-ai" : ""}`}>
      <Sidebar
        onFolder={setFolderDialog}
        onSettings={() => setSettingsOpen(true)}
      />

      <main
        className={`app-main view-${view} ${note ? "mobile-editor-open" : ""}`}
      >
        <header className="mobile-header mobile-only">
          <DiamondLogo compact />
          <strong>{note?.title ?? "Diamnote"}</strong>
          <button
            className="icon-button"
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Buscar"
          >
            <Search size={20} />
          </button>
          <button
            className="icon-button"
            type="button"
            onClick={() => setAreasOpen(true)}
            aria-label="Abrir carpetas y etiquetas"
          >
            <Menu size={20} />
          </button>
        </header>

        {view === "notes" && <NoteList />}
        <Suspense
          fallback={<div className="list-empty flex-1">Preparando…</div>}
        >
          {view === "courses" && <CoursesView />}
          {view === "files" && <FilesView />}
          {view === "brain" && <BrainView />}
          {view === "notes" && (
            <section className="workspace-area">
              {note ? (
                <>
                  <NoteEditor
                    key={note.id}
                    note={note}
                    mode={editorMode}
                    infoOpen={settings.showInfoPanel}
                    onModeChange={setEditorMode}
                    onToggleInfo={() =>
                      void updateSetting(
                        "showInfoPanel",
                        !settings.showInfoPanel,
                      )
                    }
                    onBack={() => void openNote(null)}
                  />
                  {settings.showInfoPanel && !aiOpen && (
                    <NoteInfo note={note} />
                  )}
                </>
              ) : (
                <Welcome />
              )}
            </section>
          )}
        </Suspense>

        {!note && (
          <>
            {view === "notes" && (
              <button
                className="fab mobile-only"
                type="button"
                onClick={() => void newNote()}
                aria-label="Nueva nota"
              >
                <FilePlus2 size={23} />
              </button>
            )}
            <MobileNavigation
              onFolders={() => setAreasOpen(true)}
              onSettings={() => setSettingsOpen(true)}
            />
          </>
        )}
      </main>
      {aiOpen && <AiPanel />}

      {paletteOpen && (
        <CommandPalette onSettings={() => setSettingsOpen(true)} />
      )}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      {areasOpen && (
        <Modal title="Carpetas y etiquetas" onClose={() => setAreasOpen(false)}>
          <KnowledgeAreas onFolder={setFolderDialog} />
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setAreasOpen(false);
                void useUiStore.getState().setView("files");
              }}
            >
              Archivos
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() =>
                void useUiStore.getState().setFilter({ kind: "trash" })
              }
            >
              Abrir papelera
            </button>
          </div>
        </Modal>
      )}
      {folderDialog && (
        <FolderModal
          key={folderDialog.mode}
          dialog={folderDialog}
          onChange={setFolderDialog}
        />
      )}
      {viewer && <AttachmentViewer key={viewer.id} attachment={viewer} />}

      {(error ?? notice) && (
        <div
          className={`toast ${error ? "toast-error" : ""}`}
          role={error ? "alert" : "status"}
          popover="manual"
          ref={(element) => {
            // En la capa superior, para que se lea también sobre una ventana abierta.
            if (element && !element.matches(":popover-open"))
              element.showPopover?.();
          }}
          key={error ?? notice}
        >
          <span>{error ?? notice}</span>
          <button
            type="button"
            onClick={() => {
              useNotesStore.getState().clearError();
              useNotesStore.getState().notify(null);
              useSettingsStore.getState().clearError();
            }}
            aria-label="Cerrar aviso"
          >
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
