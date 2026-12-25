import { StrictMode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RichTextEditor } from "@/components/editor/RichTextEditor";

describe("FormattingToolbar lifecycle", () => {
  it("keeps the editor visible while React verifies its strict lifecycle", () => {
    const view = render(
      <StrictMode>
        <RichTextEditor
          content=""
          disabled={false}
          onChange={vi.fn()}
          onFiles={vi.fn()}
        />
      </StrictMode>,
    );

    expect(
      screen.getByRole("toolbar", { name: "Formato visual" }),
    ).toBeVisible();
    expect(
      document.querySelector(
        '[contenteditable="true"][aria-label="Contenido de la nota"]',
      ),
    ).toBeVisible();

    expect(() => view.unmount()).not.toThrow();
  });

  it("does not report a change just for opening a note", async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditor
        content={"## Título\n\n- uno\n- dos\n\n```\ncódigo\n```"}
        disabled={false}
        onChange={onChange}
        onFiles={vi.fn()}
      />,
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("exposes working insertion and link controls", () => {
    render(
      <RichTextEditor
        content="Texto enlazable"
        disabled={false}
        onChange={vi.fn()}
        onFiles={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Insertar tabla" }));
    expect(screen.getByRole("region", { name: "Editar tabla" })).toBeVisible();

    fireEvent.click(
      screen.getByRole("button", { name: "Agregar o editar enlace" }),
    );
    expect(screen.getByRole("form", { name: "Editar enlace" })).toBeVisible();
  });
});
