import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MarkdownPreview } from "@/components/editor/MarkdownPreview";
import { attachmentRepository } from "@/lib/repositories";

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

  it("does not reuse a local image while a different path is loading", async () => {
    const readImage = vi
      .spyOn(attachmentRepository, "readImage")
      .mockResolvedValueOnce("data:image/png;base64,first")
      .mockReturnValueOnce(new Promise(() => undefined));
    const firstPath = "/assets/c570f0e9-b4e4-4e0f-bb2f-1f4b056c65c7/first.png";
    const secondPath =
      "/assets/c570f0e9-b4e4-4e0f-bb2f-1f4b056c65c7/second.png";
    const view = render(
      <MarkdownPreview content={`![Primera](${firstPath})`} />,
    );

    await waitFor(() =>
      expect(screen.getByRole("img", { name: "Primera" })).toHaveAttribute(
        "src",
        "data:image/png;base64,first",
      ),
    );

    view.rerender(<MarkdownPreview content={`![Segunda](${secondPath})`} />);

    expect(
      screen.queryByRole("img", { name: "Segunda" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Cargando imagen…")).toBeInTheDocument();
    readImage.mockRestore();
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
