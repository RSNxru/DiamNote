import type { ComponentPropsWithoutRef } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";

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
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeSanitize]}
          components={{ a: SafeLink }}
        >
          {content}
        </ReactMarkdown>
      ) : (
        <p className="preview-placeholder">
          La vista previa aparecerá aquí mientras escribes Markdown.
        </p>
      )}
    </article>
  );
}
