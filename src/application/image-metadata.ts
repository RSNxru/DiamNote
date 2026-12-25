export type ImageAlignment = "left" | "center" | "right";

export type ImageDisplayMetadata = {
  align: ImageAlignment;
  width: number | null;
  height: number | null;
  originalTitle: string | null;
};

const metadataPrefix = "diamnote:";
const allowedAlignments = new Set<ImageAlignment>(["left", "center", "right"]);

const safeDimension = (value: string | null): number | null => {
  if (!value) return null;
  const dimension = Number(value);
  return Number.isFinite(dimension) && dimension >= 50 && dimension <= 2400
    ? Math.round(dimension)
    : null;
};

export const parseImageMetadata = (
  title: string | null | undefined,
): ImageDisplayMetadata => {
  if (!title?.startsWith(metadataPrefix)) {
    return {
      align: "center",
      width: null,
      height: null,
      originalTitle: title || null,
    };
  }

  const parameters = new URLSearchParams(title.slice(metadataPrefix.length));
  const alignment = parameters.get("align") as ImageAlignment | null;
  return {
    align: alignment && allowedAlignments.has(alignment) ? alignment : "center",
    width: safeDimension(parameters.get("width")),
    height: safeDimension(parameters.get("height")),
    originalTitle: parameters.get("title") || null,
  };
};

export const serializeImageMetadata = ({
  align,
  width,
  height,
  originalTitle,
}: ImageDisplayMetadata): string => {
  const parameters = new URLSearchParams();
  parameters.set("align", align);
  if (width) parameters.set("width", String(Math.round(width)));
  if (height) parameters.set("height", String(Math.round(height)));
  if (originalTitle) parameters.set("title", originalTitle);
  return `${metadataPrefix}${parameters.toString()}`;
};
