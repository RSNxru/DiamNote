import {
  createContext,
  useContext,
  type ComponentPropsWithoutRef,
} from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import {
  parseEnhancedMarkdown,
  remarkWikiLinks,
  wikiHref,
  remarkHighlight,
  type CalloutKind,
} from "@/application/enhanced-markdown";
import { MarkdownImage } from "@/components/editor/MarkdownImage";
import { vaultRepository } from "@/lib/repositories";
import { sourceHref } from "@/stores/ai-store";
import { useUiStore } from "@/stores/ui-store";

const sanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "mark", "u", "span"],
  attributes: {
    ...defaultSchema.attributes,
    mark: [...(defaultSchema.attributes?.mark ?? []), "style"],
    span: [...(defaultSchema.attributes?.span ?? []), "style"],
  },
};

/** Permite que las citas de la IA abran el documento que las respalda. */
const SourceContext = createContext<((index: number) => void) | null>(null);

function SafeLink({ href, children }: ComponentPropsWithoutRef<"a">) {
  const onSource = useContext(SourceContext);
  if (onSource && href?.startsWith(sourceHref))
    return (
      <button
        type="button"
        className="source-link"
        aria-label={`Ver fuente ${Number(href.slice(sourceHref.length)) + 1}`}
        onClick={() => onSource(Number(href.slice(sourceHref.length)))}
      >
        {children}
      </button>
    );
  if (href?.startsWith(wikiHref))
    return (
      <button
        type="button"
        className="wiki-link"
        onClick={() =>
          void useUiStore
            .getState()
            .openTarget(decodeURIComponent(href.slice(wikiHref.length)))
        }
      >
        {children}
      </button>
    );
  if (href?.startsWith("/assets/"))
    return (
      <button
        type="button"
        className="attachment-link"
        onClick={() => useUiStore.getState().openAttachment(href)}
      >
        {children}
      </button>
    );
  if (!href || !/^(https?:\/\/|mailto:)/i.test(href))
    return <span className="text-muted">{children}</span>;
  return (
    <a
      href={href}
      rel="noreferrer noopener"
      onClick={(event) => {
        // La ventana de Diamnote no navega: las webs se abren en el navegador.
        event.preventDefault();
        void vaultRepository.openExternal(href).catch(() => undefined);
      }}
    >
      {children}
    </a>
  );
}

type MarkdownPreviewProps = {
  content: string;
  onSource?: (index: number) => void;
};

export function MarkdownPreview({ content, onSource }: MarkdownPreviewProps) {
  return (
    <SourceContext value={onSource ?? null}>
      <article className="markdown-preview" data-testid="markdown-preview">
        {content.trim() ? (
          <MarkdownSegments content={content} />
        ) : (
          <p className="preview-placeholder">
            La vista previa aparecerá aquí mientras escribes Markdown.
          </p>
        )}
      </article>
    </SourceContext>
  );
}

function MarkdownSegments({ content }: { content: string }) {
  return parseEnhancedMarkdown(content).map((segment, index) => {
    if (segment.type === "divider") {
      return (
        <hr
          className={`preview-divider divider-${segment.theme}`}
          key={`${segment.type}-${index}`}
        />
      );
    }

    const body =
      segment.type === "markdown" ? (
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkWikiLinks, remarkHighlight]}
          rehypePlugins={[[rehypeSanitize, sanitizeSchema]]}
          components={{ a: SafeLink, img: MarkdownImage }}
        >
          {segment.content}
        </ReactMarkdown>
      ) : (
        <MarkdownSegments content={segment.content} />
      );
    if (segment.type === "alignment") {
      return (
        <section
          className={`markdown-alignment align-${segment.alignment}`}
          key={`${segment.type}-${index}`}
        >
          {body}
        </section>
      );
    }
    if (segment.type === "callout") {
      return (
        <aside
          className={`note-callout callout-${segment.kind}`}
          key={`${segment.type}-${index}`}
        >
          <strong className="callout-title">
            {calloutLabel[segment.kind]}
          </strong>
          <div>{body}</div>
        </aside>
      );
    }
    if (segment.type === "table") {
      return (
        <section
          className={`preview-table-theme table-theme-${segment.theme}`}
          key={`${segment.type}-${index}`}
        >
          {body}
        </section>
      );
    }
    return <div key={`${segment.type}-${index}`}>{body}</div>;
  });
}

const calloutLabel: Record<CalloutKind, string> = {
  note: "Apunte",
  tip: "Consejo",
  remember: "Recordar",
  warning: "Advertencia",
};
