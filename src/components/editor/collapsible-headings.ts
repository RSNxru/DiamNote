import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

type CollapsedHeadingState = Set<number>;

const collapsePluginKey = new PluginKey<CollapsedHeadingState>(
  "diamnoteCollapsedHeadings",
);

export const isHeadingSectionCollapsed = (
  state: Parameters<typeof collapsePluginKey.getState>[0],
  position: number,
) => collapsePluginKey.getState(state)?.has(position) ?? false;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    collapsibleHeadings: {
      toggleHeadingSection: (position: number) => ReturnType;
      expandAllHeadingSections: () => ReturnType;
    };
  }
}

const createToggle = (
  view: EditorView,
  position: number,
  collapsed: boolean,
) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "heading-fold-toggle";
  button.contentEditable = "false";
  button.dataset.collapsed = String(collapsed);
  button.setAttribute(
    "aria-label",
    collapsed ? "Expandir sección" : "Contraer sección",
  );
  button.setAttribute("aria-expanded", String(!collapsed));
  button.textContent = collapsed ? "›" : "⌄";
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => {
    view.dispatch(
      view.state.tr.setMeta(collapsePluginKey, { toggle: position }),
    );
  });
  return button;
};

export const CollapsibleHeadings = Extension.create({
  name: "collapsibleHeadings",

  addCommands() {
    return {
      toggleHeadingSection:
        (position) =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            dispatch(tr.setMeta(collapsePluginKey, { toggle: position }));
          }
          return true;
        },
      expandAllHeadingSections:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch)
            dispatch(tr.setMeta(collapsePluginKey, { expandAll: true }));
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<CollapsedHeadingState>({
        key: collapsePluginKey,
        state: {
          init: () => new Set<number>(),
          apply: (transaction, previous) => {
            const mapped = new Set<number>();
            previous.forEach((position) => {
              const result = transaction.mapping.mapResult(position);
              if (!result.deleted) mapped.add(result.pos);
            });

            const meta = transaction.getMeta(collapsePluginKey) as
              { toggle?: number; expandAll?: boolean } | undefined;
            if (meta?.expandAll) return new Set<number>();
            if (meta?.toggle !== undefined) {
              if (mapped.has(meta.toggle)) mapped.delete(meta.toggle);
              else mapped.add(meta.toggle);
            }
            return mapped;
          },
        },
        props: {
          decorations: (state) => {
            const collapsed = collapsePluginKey.getState(state) ?? new Set();
            const decorations: Decoration[] = [];
            let hiddenUnderLevel: number | null = null;

            state.doc.forEach((node, position) => {
              const isHeading = node.type.name === "heading";
              const level = isHeading ? Number(node.attrs.level) : 0;

              if (
                hiddenUnderLevel !== null &&
                isHeading &&
                level <= hiddenUnderLevel
              ) {
                hiddenUnderLevel = null;
              }

              if (hiddenUnderLevel !== null) {
                decorations.push(
                  Decoration.node(position, position + node.nodeSize, {
                    class: "is-hidden-by-heading",
                  }),
                );
                return;
              }

              if (!isHeading) return;
              const isCollapsed = collapsed.has(position);
              decorations.push(
                Decoration.node(position, position + node.nodeSize, {
                  class: isCollapsed ? "is-collapsed-heading" : "",
                }),
                Decoration.widget(
                  position + 1,
                  (view) => createToggle(view, position, isCollapsed),
                  { key: `heading-fold-${position}-${isCollapsed}`, side: -1 },
                ),
              );
              if (isCollapsed) hiddenUnderLevel = level;
            });

            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
