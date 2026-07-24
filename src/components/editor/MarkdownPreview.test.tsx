import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MarkdownPreview } from "@/components/editor/MarkdownPreview";

describe("MarkdownPreview", () => {
  it("renders GitHub-style task lists and strips dangerous HTML", () => {
    const { container } = render(
      <MarkdownPreview
        content={"- [x] Seguro\n\n<script>alert('x')</script>"}
      />,
    );
    expect(screen.getByText("Seguro")).toBeInTheDocument();
    expect(container.querySelector("script")).not.toBeInTheDocument();
  });

  it("does not create a clickable javascript link", () => {
    render(<MarkdownPreview content="[Peligro](javascript:alert(1))" />);
    expect(
      screen.queryByRole("link", { name: "Peligro" }),
    ).not.toBeInTheDocument();
  });
});
