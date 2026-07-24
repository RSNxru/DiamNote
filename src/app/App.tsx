import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { FilePlus2, FolderPlus, Menu, Sparkles, X } from "lucide-react";
import type { Folder } from "@/domain/entities/folder";
import type { EditorMode, Note, NoteListFilter } from "@/domain/entities/note";
import { DiamondLogo } from "@/components/common/DiamondLogo";
import { Modal } from "@/components/common/Modal";
import type { NoteEditorHandle } from "@/components/editor/NoteEditor";
import { FolderTree } from "@/components/navigation/FolderTree";
import { MobileNavigation } from "@/components/navigation/MobileNavigation";
import { Sidebar } from "@/components/navigation/Sidebar";
import { NoteInfo } from "@/components/notes/NoteInfo";
import { NoteList } from "@/components/notes/NoteList";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { invokeNative } from "@/infrastructure/tauri/invoke";
import { useNotesStore } from "@/stores/notes-store";
import { useSettingsStore } from "@/stores/settings-store";

type FolderDialog =
  | { mode: "create"; parentId: string | null }
  | { mode: "rename"; folder: Folder };

const NoteEditor = lazy(async () => {
  const module = await import("@/components/editor/NoteEditor");
  return { default: module.NoteEditor };
});

const filterTitle: Record<NoteListFilter, string> = {
  all: "Notas",
  recent: "Recientes",
  favorites: "Favoritos",
  trash: "Papelera",
};

export function App() {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const selectedNoteId = useNotesStore((state) => state.selectedNoteId);
  const filter = useNotesStore((state) => state.filter);
  const query = useNotesStore((state) => state.query);
  const isLoading = useNotesStore((state) => state.isLoading);
  const error = useNotesStore((state) => state.error);
  const initialize = useNotesStore((state) => state.initialize);
  const selectNote = useNotesStore((state) => state.selectNote);
  const setFilter = useNotesStore((state) => state.setFilter);
  const search = useNotesStore((state) => state.search);
  const createNote = useNotesStore((state) => state.createNote);
  const createFolder = useNotesStore((state) => state.createFolder);
  const renameFolder = useNotesStore((state) => state.renameFolder);
  const moveNote = useNotesStore((state) => state.moveNote);
  const restoreNote = useNotesStore((state) => state.restoreNote);
  const deleteNote = useNotesStore((state) => state.deleteNote);
  const clearError = useNotesStore((state) => state.clearError);
  const settings = useSettingsStore((state) => state.settings);
  const settingsError = useSettingsStore((state) => state.error);
  const loadSettings = useSettingsStore((state) => state.load);
  const clearSettingsError = useSettingsStore((state) => state.clearError);
  const [editorMode, setEditorMode] = useState<EditorMode>("edit");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [folderDialog, setFolderDialog] = useState<FolderDialog | null>(null);
  const [folderName, setFolderName] = useState("");
  const [deleteCandidate, setDeleteCandidate] = useState<Note | null>(null);
  const editorRef = useRef<NoteEditorHandle>(null);
  const selectedNote = notes.find((note) => note.id === selectedNoteId) ?? null;

  useEffect(() => {
    const start = async () => {
      try {
        await invokeNative("initialize_app");
      } catch {
        // initialize() below exposes the actionable native-storage message.
      }
      await Promise.all([initialize(), loadSettings()]);
    };
    void start();
  }, [initialize, loadSettings]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applySystemTheme = () => {
      if (settings.theme === "system")
        document.documentElement.classList.toggle("dark", media.matches);
    };
    media.addEventListener("change", applySystemTheme);
    return () => media.removeEventListener("change", applySystemTheme);
  }, [settings.theme]);

  const flushAnd = async (action: () => void | Promise<void>) => {
    const saved = await editorRef.current?.flush();
    if (saved === false) return;
    await action();
  };

  const changeFilter = (next: NoteListFilter) => {
    void flushAnd(async () => {
      selectNote(null);
      await setFilter(next);
    });
  };

  const chooseNote = (note: Note) => {
    if (note.id === selectedNoteId) return;
    void flushAnd(() => {
      selectNote(note.id);
      setEditorMode("edit");
    });
  };

  const openFolderDialog = (dialog: FolderDialog) => {
    setFolderName(dialog.mode === "rename" ? dialog.folder.name : "");
    setFolderDialog(dialog);
  };

  const submitFolder = async () => {
    if (!folderDialog) return;
    if (folderDialog.mode === "create") {
      const result = await createFolder({
        name: folderName,
        parentId: folderDialog.parentId,
      });
      if (result) setFolderDialog(null);
    } else {
      await renameFolder(folderDialog.folder.id, folderName);
      if (!useNotesStore.getState().error) setFolderDialog(null);
    }
  };

  const makeNote = (folderId: string | null = null) => {
    setFoldersOpen(false);
    void flushAnd(async () => {
      await createNote(folderId);
      setEditorMode("edit");
    });
  };

  return (
    <div className="app-shell">
      <Sidebar
        filter={filter}
        folders={folders}
        onFilter={changeFilter}
        onCreateNote={makeNote}
        onCreateFolder={(parentId = null) =>
          openFolderDialog({ mode: "create", parentId })
        }
        onRenameFolder={(folder) =>
          openFolderDialog({ mode: "rename", folder })
        }
        onSettings={() => setSettingsOpen(true)}
      />

      <main className={`app-main ${selectedNote ? "mobile-editor-open" : ""}`}>
        <header className="mobile-header mobile-only">
          <DiamondLogo compact />
          <strong>
            {selectedNote ? selectedNote.title : filterTitle[filter]}
          </strong>
          <button
            className="icon-button"
            type="button"
            onClick={() => setFoldersOpen(true)}
            aria-label="Abrir carpetas"
          >
            <Menu size={20} />
          </button>
        </header>

        <NoteList
          notes={notes}
          selectedId={selectedNoteId}
          filter={filter}
          query={query}
          isLoading={isLoading}
          onSearch={(value) => void search(value)}
          onSelect={chooseNote}
          onRestore={(id) => void restoreNote(id)}
          onDelete={setDeleteCandidate}
        />

        <section className="workspace-area">
          {selectedNote ? (
            <>
              <Suspense
                fallback={
                  <div className="list-empty flex-1">Preparando el editor…</div>
                }
              >
                <NoteEditor
                  ref={editorRef}
                  note={selectedNote}
                  mode={editorMode}
                  onModeChange={setEditorMode}
                  onBack={() => void flushAnd(() => selectNote(null))}
                />
              </Suspense>
              {settings.showInfoPanel && !selectedNote.isDeleted && (
                <NoteInfo
                  note={selectedNote}
                  folders={folders}
                  onMove={(folderId) =>
                    void flushAnd(() => moveNote(selectedNote.id, folderId))
                  }
                />
              )}
            </>
          ) : (
            <section className="welcome-panel">
              <span className="welcome-gem">
                <Sparkles size={29} />
              </span>
              <p className="eyebrow">Tu espacio local-first</p>
              <h2>Construye tu cerebro digital.</h2>
              <p>
                Cada carpeta será un área de conocimiento. Cada nota, una nueva
                neurona que permanece bajo tu control.
              </p>
              {filter === "trash" ? (
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => changeFilter("all")}
                >
                  Volver a mis notas
                </button>
              ) : (
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => makeNote(null)}
                  >
                    <FilePlus2 size={17} /> Crear mi primera nota
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() =>
                      openFolderDialog({ mode: "create", parentId: null })
                    }
                  >
                    <FolderPlus size={17} /> Crear una carpeta
                  </button>
                </div>
              )}
            </section>
          )}
        </section>

        {!selectedNote && (
          <button
            className="fab mobile-only"
            type="button"
            onClick={() => makeNote(null)}
            aria-label="Nueva nota"
          >
            <FilePlus2 size={23} />
          </button>
        )}
        {!selectedNote && (
          <MobileNavigation
            filter={filter}
            onFilter={changeFilter}
            onFolders={() => setFoldersOpen(true)}
            onSettings={() => setSettingsOpen(true)}
          />
        )}
      </main>

      {(error ?? settingsError) && (
        <div className="toast-error" role="alert">
          <span>{error ?? settingsError}</span>
          <button
            type="button"
            onClick={() => {
              clearError();
              clearSettingsError();
            }}
            aria-label="Cerrar error"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}

      {foldersOpen && (
        <Modal
          title="Áreas de conocimiento"
          onClose={() => setFoldersOpen(false)}
          footer={
            <button
              className="secondary-button"
              type="button"
              onClick={() =>
                openFolderDialog({ mode: "create", parentId: null })
              }
            >
              <FolderPlus size={16} /> Nueva carpeta
            </button>
          }
        >
          <FolderTree
            folders={folders}
            onCreateNote={makeNote}
            onCreateChild={(parentId) =>
              openFolderDialog({ mode: "create", parentId })
            }
            onRename={(folder) => openFolderDialog({ mode: "rename", folder })}
          />
          <button
            className="mt-5 text-sm text-danger"
            type="button"
            onClick={() => {
              setFoldersOpen(false);
              changeFilter("trash");
            }}
          >
            Abrir papelera
          </button>
        </Modal>
      )}

      {folderDialog && (
        <Modal
          title={
            folderDialog.mode === "create"
              ? folderDialog.parentId
                ? "Nueva subcarpeta"
                : "Nueva carpeta"
              : "Renombrar carpeta"
          }
          onClose={() => setFolderDialog(null)}
          footer={
            <>
              <button
                className="ghost-button"
                type="button"
                onClick={() => setFolderDialog(null)}
              >
                Cancelar
              </button>
              <button
                className="primary-button"
                type="button"
                onClick={() => void submitFolder()}
                disabled={!folderName.trim()}
              >
                Guardar
              </button>
            </>
          }
        >
          <label className="form-field">
            Nombre
            <input
              autoFocus
              value={folderName}
              maxLength={200}
              onChange={(event) => setFolderName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submitFolder();
              }}
              placeholder="Ej. Informática"
            />
          </label>
        </Modal>
      )}

      {deleteCandidate && (
        <Modal
          title="Eliminar definitivamente"
          onClose={() => setDeleteCandidate(null)}
          footer={
            <>
              <button
                className="ghost-button"
                type="button"
                onClick={() => setDeleteCandidate(null)}
              >
                Cancelar
              </button>
              <button
                className="danger-button"
                type="button"
                onClick={async () => {
                  await deleteNote(deleteCandidate.id);
                  setDeleteCandidate(null);
                }}
              >
                Eliminar para siempre
              </button>
            </>
          }
        >
          <p className="leading-relaxed text-muted">
            Esta acción eliminará{" "}
            <strong className="text-ink">{deleteCandidate.title}</strong> y su
            archivo Markdown. No se puede deshacer.
          </p>
        </Modal>
      )}
    </div>
  );
}
