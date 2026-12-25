import { Extension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { titleKey, wikiLinkBase } from "@/application/knowledge";
import { useNotesStore } from "@/stores/notes-store";

const key = new PluginKey<DecorationSet>("knowledgeDecorations");
const tagPattern = /(?<=^|[\s(])#[\p{L}\p{N}_/-]*\p{L}[\p{L}\p{N}_/-]*/gu;

const decorate = (document: ProseMirrorNode): DecorationSet => {
  const titles = new Set(
    useNotesStore.getState().notes.map((note) => titleKey(note.title)),
  );
  const decorations: Decoration[] = [];
  document.descendants((node, position, parent) => {
    if (node.type.name === "wikiLink") {
      const target = String(node.attrs.target);
      if (
        !titles.has(titleKey(target)) &&
        !titles.has(titleKey(wikiLinkBase(target)))
      )
        decorations.push(
          Decoration.node(position, position + node.nodeSize, {
            class: "is-missing",
            title: "Esta nota todavía no existe. Haz clic para crearla.",
          }),
        );
    } else if (
      node.isText &&
      !parent?.type.spec.code &&
      !node.marks.some((mark) => mark.type.spec.code)
    ) {
      for (const match of (node.text ?? "").matchAll(tagPattern)) {
        const from = position + match.index;
        decorations.push(
          Decoration.inline(from, from + match[0].length, {
            class: "inline-tag",
          }),
        );
      }
    }
  });
  return DecorationSet.create(document, decorations);
};

/** Colorea `#etiquetas` y marca los enlaces a notas que aún no existen. */
export const KnowledgeDecorations = Extension.create({
  name: "knowledgeDecorations",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, state) => decorate(state.doc),
          apply: (transaction, previous) =>
            transaction.docChanged || transaction.getMeta(key)
              ? decorate(transaction.doc)
              : previous,
        },
        props: { decorations: (state) => key.getState(state) },
        view: (view) => {
          const unsubscribe = useNotesStore.subscribe((state, previous) => {
            if (state.notes !== previous.notes)
              view.dispatch(view.state.tr.setMeta(key, true));
          });
          return { destroy: unsubscribe };
        },
      }),
    ];
  },
});
