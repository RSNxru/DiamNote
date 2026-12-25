import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import type { LucideIcon } from "lucide-react";
import type { SuggestionProps } from "@tiptap/suggestion";

export type SuggestionItem = {
  id: string;
  label: string;
  detail?: string;
  icon: LucideIcon;
};

export type SuggestionMenuHandle = {
  onKeyDown: (event: KeyboardEvent) => boolean;
};

type SuggestionMenuProps = Pick<
  SuggestionProps<SuggestionItem>,
  "items" | "command"
> & { label: string; ref?: Ref<SuggestionMenuHandle> };

export function SuggestionMenu({
  items,
  command,
  label,
  ref,
}: SuggestionMenuProps) {
  const [selection, setSelection] = useState({ items, index: 0 });
  const activeRef = useRef<HTMLButtonElement>(null);
  // Con resultados nuevos, la selección vuelve al primero.
  const index = selection.items === items ? selection.index : 0;

  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [index]);

  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      if (!items.length) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : items.length - 1;
        setSelection({ items, index: (index + step) % items.length });
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const item = items[index];
        if (item) command(item);
        return true;
      }
      return false;
    },
  }));

  if (!items.length) return null;
  return (
    <div className="suggestion-menu" role="listbox" aria-label={label}>
      {items.map((item, position) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            ref={position === index ? activeRef : null}
            type="button"
            role="option"
            aria-selected={position === index}
            className={position === index ? "active" : ""}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setSelection({ items, index: position })}
            onClick={() => command(item)}
          >
            <Icon size={16} />
            <span>{item.label}</span>
            {item.detail && <small>{item.detail}</small>}
          </button>
        );
      })}
    </div>
  );
}
