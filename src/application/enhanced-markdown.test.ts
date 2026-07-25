import { describe, expect, it } from "vitest";
import { parseEnhancedMarkdown } from "@/application/enhanced-markdown";

describe("enhanced Markdown directives", () => {
  it("parses alignment and callout blocks while preserving normal Markdown", () => {
    expect(
      parseEnhancedMarkdown(
        "Inicio\n\n:::align=center\n## Centro\n:::\n:::callout=tip\n**Consejo**\n:::",
      ),
    ).toEqual([
      { type: "markdown", content: "Inicio\n" },
      { type: "alignment", alignment: "center", content: "## Centro" },
      { type: "callout", kind: "tip", content: "**Consejo**" },
    ]);
  });

  it("keeps an unclosed directive as recoverable plain Markdown", () => {
    expect(parseEnhancedMarkdown(":::callout=note\nSin cierre")).toEqual([
      { type: "markdown", content: ":::callout=note\nSin cierre" },
    ]);
  });

  it("keeps nested directives inside their matching closing marker", () => {
    expect(
      parseEnhancedMarkdown(":::callout=tip\n:::align=center\nDato\n:::\n:::"),
    ).toEqual([
      {
        type: "callout",
        kind: "tip",
        content: ":::align=center\nDato\n:::",
      },
    ]);
  });

  it("recognizes justified text and warning blocks", () => {
    expect(
      parseEnhancedMarkdown(
        ":::align=justify\nTexto largo\n:::\n:::callout=warning\nCuidado\n:::",
      ),
    ).toEqual([
      { type: "alignment", alignment: "justify", content: "Texto largo" },
      { type: "callout", kind: "warning", content: "Cuidado" },
    ]);
  });

  it("recognizes themed tables and colored dividers", () => {
    expect(
      parseEnhancedMarkdown(
        ":::divider=amber\n:::\n:::table=blue\n| A |\n| --- |\n| B |\n:::",
      ),
    ).toEqual([
      { type: "divider", theme: "amber" },
      {
        type: "table",
        theme: "blue",
        content: "| A |\n| --- |\n| B |",
      },
    ]);
  });
});
