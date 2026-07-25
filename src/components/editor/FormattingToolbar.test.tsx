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
          isAddingImage={false}
          onChange={vi.fn()}
          onAddImage={vi.fn()}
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

  it("exposes working insertion and link controls", () => {
    render(
      <RichTextEditor
        content="Texto enlazable"
        disabled={false}
        isAddingImage={false}
        onChange={vi.fn()}
        onAddImage={vi.fn()}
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
