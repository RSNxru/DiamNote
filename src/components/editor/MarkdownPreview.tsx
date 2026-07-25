import type { ComponentPropsWithoutRef } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import {
  parseEnhancedMarkdown,
  remarkHighlight,
  type CalloutKind,
} from "@/application/enhanced-markdown";
import { MarkdownImage } from "@/components/editor/MarkdownImage";

const sanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "mark", "u", "span"],
  attributes: {
    ...defaultSchema.attributes,
    mark: [...(defaultSchema.attributes?.mark ?? []), "style"],
    span: [...(defaultSchema.attributes?.span ?? []), "style"],
  },
};

const SafeLink = ({
  href,
  children,
  ...props
}: ComponentPropsWithoutRef<"a">) => {
  const isSafe =
    href?.startsWith("https://") ||
    href?.startsWith("http://") ||
    href?.startsWith("mailto:");
  if (!isSafe) return <span className="text-muted">{children}</span>;
  return (
    <a {...props} href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  );
};

export function MarkdownPreview({ content }: { content: string }) {
  return (
    <article className="markdown-preview" data-testid="markdown-preview">
      {content.trim() ? (
        <MarkdownSegments content={content} />
      ) : (
        <p className="preview-placeholder">
          La vista previa aparecerá aquí mientras escribes Markdown.
        </p>
      )}
    </article>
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
          remarkPlugins={[remarkGfm, remarkHighlight]}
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
