import { describe, expect, it } from "vitest";
import {
  parseImageMetadata,
  serializeImageMetadata,
} from "@/application/image-metadata";

describe("image metadata", () => {
  it("uses safe defaults for ordinary Markdown images", () => {
    expect(parseImageMetadata("Una portada")).toEqual({
      align: "center",
      width: null,
      height: null,
      originalTitle: "Una portada",
    });
  });

  it("round-trips size, alignment and the original title", () => {
    const title = serializeImageMetadata({
      align: "right",
      width: 640,
      height: 360,
      originalTitle: "Diagrama final",
    });
    expect(parseImageMetadata(title)).toEqual({
      align: "right",
      width: 640,
      height: 360,
      originalTitle: "Diagrama final",
    });
  });

  it("rejects dimensions outside the editor limits", () => {
    expect(
      parseImageMetadata("diamnote:align=center&width=99999&height=-3"),
    ).toMatchObject({ width: null, height: null });
  });
});
