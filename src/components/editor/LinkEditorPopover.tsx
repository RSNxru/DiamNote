import { useState } from "react";
import { Link2, Unlink, X } from "lucide-react";

type LinkEditorPopoverProps = {
  initialValue: string;
  hasLink: boolean;
  onApply: (href: string) => void;
  onRemove: () => void;
  onClose: () => void;
};

const normalizeLink = (value: string): string | null => {
  const candidate = value.trim();
  if (!candidate) return null;
  const withProtocol = /^[a-z][a-z\d+.-]*:/i.test(candidate)
    ? candidate
    : `https://${candidate}`;

  try {
    const url = new URL(withProtocol);
    return ["http:", "https:", "mailto:"].includes(url.protocol)
      ? url.href
      : null;
  } catch {
    return null;
  }
};

export function LinkEditorPopover({
  initialValue,
  hasLink,
  onApply,
  onRemove,
  onClose,
}: LinkEditorPopoverProps) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="link-popover"
      aria-label="Editar enlace"
      onSubmit={(event) => {
        event.preventDefault();
        const normalized = normalizeLink(value);
        if (!normalized) {
          setError("Escribe una dirección http, https o correo válida.");
          return;
        }
        onApply(normalized);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <header>
        <span>
          <Link2 size={15} /> Enlace
        </span>
        <button type="button" onClick={onClose} aria-label="Cerrar enlace">
          <X size={15} />
        </button>
      </header>
      <label>
        Dirección
        <input
          autoFocus
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder="https://ejemplo.com"
          inputMode="url"
        />
      </label>
      {error && <span className="link-popover-error">{error}</span>}
      <footer>
        {hasLink && (
          <button
            className="ghost-button danger-hover"
            type="button"
            onClick={onRemove}
          >
            <Unlink size={14} /> Quitar
          </button>
        )}
        <button className="primary-button" type="submit">
          Aplicar
        </button>
      </footer>
    </form>
  );
}
