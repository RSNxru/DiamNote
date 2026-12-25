import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MarkdownPreview } from "@/components/editor/MarkdownPreview";
import { attachmentRepository } from "@/lib/repositories";
import { useUiStore } from "@/stores/ui-store";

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

  it("replaces a local image instead of keeping the previous one", () => {
    const owner = "/assets/c570f0e9-b4e4-4e0f-bb2f-1f4b056c65c7";
    const view = render(
      <MarkdownPreview content={`![Primera](${owner}/first.png)`} />,
    );
    const first = screen.getByRole("img", { name: "Primera" });
    expect(first).toHaveAttribute(
      "src",
      attachmentRepository.url(`${owner}/first.png`),
    );

    view.rerender(
      <MarkdownPreview content={`![Segunda](${owner}/second.png)`} />,
    );
    expect(screen.getByRole("img", { name: "Segunda" })).not.toBe(first);
  });

  it("opens linked notes and attachments inside Diamnote", () => {
    const openTarget = vi.fn();
    const openAttachment = vi.fn();
    useUiStore.setState({ openTarget, openAttachment });
    render(
      <MarkdownPreview
        content={
          "Ver [[Redes (TCP/IP)|redes]] y [guía](/assets/a/guia.pdf). `[[no]]`"
        }
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "redes" }));
    expect(openTarget).toHaveBeenCalledWith("Redes (TCP/IP)");
    fireEvent.click(screen.getByRole("button", { name: "guía" }));
    expect(openAttachment).toHaveBeenCalledWith("/assets/a/guia.pdf");
    expect(screen.getByText("[[no]]").tagName).toBe("CODE");
  });

  it("links AI citations to their source", () => {
    const onSource = vi.fn();
    render(
      <MarkdownPreview content="Una idea [2](#fuente/1)" onSource={onSource} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ver fuente 2" }));
    expect(onSource).toHaveBeenCalledWith(1);
  });

  it("renders highlights, underlines, alignment and visual callouts", () => {
    const { container } = render(
      <MarkdownPreview
        content={
          "==clave== y ++subrayado++\n\n:::align=center\nCentro\n:::\n:::callout=remember\nMañana\n:::"
        }
      />,
    );
    expect(container.querySelector("mark")).toHaveTextContent("clave");
    expect(container.querySelector("u")).toHaveTextContent("subrayado");
    expect(container.querySelector(".align-center")).toHaveTextContent(
      "Centro",
    );
    expect(screen.getByText("Recordar")).toBeInTheDocument();
    expect(container.querySelector(".callout-remember")).toHaveTextContent(
      "Mañana",
    );
  });

  it("renders safe colors, dividers and table themes", () => {
    const { container } = render(
      <MarkdownPreview
        content={[
          "{{color=#b45309}}Ámbar{{/color}} y {{highlight=#bfdbfe}}clave{{/highlight}}",
          "",
          ":::divider=red",
          ":::",
          ":::table=green",
          "| Campo | Valor |",
          "| --- | --- |",
          "| A | B |",
          ":::",
        ].join("\n")}
      />,
    );

    expect(screen.getByText("Ámbar")).toHaveStyle({ color: "#b45309" });
    expect(screen.getByText("clave")).toHaveStyle({
      backgroundColor: "#bfdbfe",
    });
    expect(container.querySelector(".divider-red")).toBeInTheDocument();
    expect(
      container.querySelector(".table-theme-green table"),
    ).toBeInTheDocument();
  });
});
