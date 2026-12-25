import { useState } from "react";
import { FolderPlus, Trash2 } from "lucide-react";
import { folderBranch, folderPath } from "@/application/knowledge";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { Modal } from "@/components/common/Modal";
import type { Folder } from "@/domain/entities/folder";
import { plural } from "@/lib/format";
import { useNotesStore } from "@/stores/notes-store";
import { useUiStore } from "@/stores/ui-store";

export type FolderDialog =
  | { mode: "create"; parentId: string | null }
  | { mode: "manage"; folder: Folder };

type FolderModalProps = {
  dialog: FolderDialog;
  onChange: (dialog: FolderDialog | null) => void;
};

export function FolderModal({ dialog, onChange }: FolderModalProps) {
  const folders = useNotesStore((state) => state.folders);
  const notes = useNotesStore((state) => state.notes);
  const createFolder = useNotesStore((state) => state.createFolder);
  const renameFolder = useNotesStore((state) => state.renameFolder);
  const moveFolder = useNotesStore((state) => state.moveFolder);
  const deleteFolder = useNotesStore((state) => state.deleteFolder);
  const folder = dialog.mode === "manage" ? dialog.folder : null;
  const [name, setName] = useState(folder?.name ?? "");
  const [parentId, setParentId] = useState(
    dialog.mode === "manage" ? dialog.folder.parentId : dialog.parentId,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const branch = folder ? folderBranch(folders, folder.id) : new Set<string>();

  const submit = async () => {
    if (!name.trim()) return;
    if (!folder) {
      if (await createFolder({ name, parentId })) onChange(null);
      return;
    }
    if (name.trim() !== folder.name && !(await renameFolder(folder.id, name)))
      return;
    if (
      parentId !== folder.parentId &&
      !(await moveFolder(folder.id, parentId))
    )
      return;
    onChange(null);
  };

  if (folder && isDeleting) {
    const inside = notes.filter(
      (note) => note.folderId && branch.has(note.folderId),
    ).length;
    return (
      <ConfirmModal
        title="Eliminar carpeta"
        confirmLabel="Eliminar carpeta"
        onClose={() => onChange(null)}
        onConfirm={async () => {
          const { filter, setFilter } = useUiStore.getState();
          if (filter.kind === "folder" && branch.has(filter.folderId))
            await setFilter({ kind: "all" });
          await deleteFolder(folder.id);
        }}
      >
        Se eliminará <strong className="text-ink">{folder.name}</strong>
        {branch.size > 1 && " con sus subcarpetas"}.{" "}
        {inside > 0
          ? `${plural(inside, "nota pasará", "notas pasarán")} a la papelera y podrás restaurarlas.`
          : "No contiene notas."}
      </ConfirmModal>
    );
  }

  return (
    <Modal
      title={folder ? "Opciones de carpeta" : "Nueva carpeta"}
      onClose={() => onChange(null)}
      footer={
        <>
          {folder && (
            <button
              className="ghost-button danger-hover mr-auto"
              type="button"
              onClick={() => setIsDeleting(true)}
            >
              <Trash2 size={15} /> Eliminar
            </button>
          )}
          <button
            className="ghost-button"
            type="button"
            onClick={() => onChange(null)}
          >
            Cancelar
          </button>
          <button
            className="primary-button"
            type="button"
            onClick={() => void submit()}
            disabled={!name.trim()}
          >
            Guardar
          </button>
        </>
      }
    >
      <div className="settings-form">
        <label className="form-field">
          Nombre
          <input
            data-autofocus
            value={name}
            maxLength={200}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void submit();
            }}
            placeholder="Ej. Informática"
          />
        </label>
        <label>
          Dentro de
          <select
            value={parentId ?? ""}
            onChange={(event) => setParentId(event.target.value || null)}
          >
            <option value="">Ninguna (carpeta principal)</option>
            {folders
              .filter((candidate) => !branch.has(candidate.id))
              .map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {folderPath(folders, candidate.id)}
                </option>
              ))}
          </select>
        </label>
        {folder && (
          <button
            className="secondary-button justify-self-start"
            type="button"
            onClick={() => onChange({ mode: "create", parentId: folder.id })}
          >
            <FolderPlus size={16} /> Nueva subcarpeta
          </button>
        )}
      </div>
    </Modal>
  );
}
