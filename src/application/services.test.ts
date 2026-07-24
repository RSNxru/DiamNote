import { describe, expect, it } from "vitest";
import { validateFolderInput } from "@/application/services";

describe("validateFolderInput", () => {
  it("rejects path traversal and separators", () => {
    expect(() => validateFolderInput({ name: "../secrets" })).toThrow(
      "caracteres no permitidos",
    );
    expect(() => validateFolderInput({ name: "folder/name" })).toThrow(
      "caracteres no permitidos",
    );
  });

  it("trims a valid folder name", () => {
    expect(validateFolderInput({ name: "  Docker  " }).name).toBe("Docker");
  });
});
