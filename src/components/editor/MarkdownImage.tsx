import { useState } from "react";
import { parseImageMetadata } from "@/application/image-metadata";
import { attachmentRepository } from "@/lib/repositories";

type MarkdownImageProps = {
  src?: string | undefined;
  alt?: string | undefined;
  title?: string | undefined;
};

const remoteImagePattern = /^https?:\/\//i;

export function MarkdownImage({ src, alt = "", title }: MarkdownImageProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const isLocal = src?.startsWith("/assets/") ?? false;
  const metadata = parseImageMetadata(title);

  if (!src || (!isLocal && !remoteImagePattern.test(src))) {
    return (
      <span className="image-fallback">
        Imagen no permitida: {alt || "sin descripción"}
      </span>
    );
  }
  if (failedSource === src) {
    return (
      <span className="image-fallback">
        No se pudo cargar: {alt || "imagen"}
      </span>
    );
  }
  return (
    <span className={`note-image-frame align-${metadata.align}`}>
      <img
        // Una imagen distinta empieza de cero: no muestra la anterior mientras carga.
        key={src}
        className="note-image"
        src={isLocal ? attachmentRepository.url(src) : src}
        alt={alt}
        title={metadata.originalTitle ?? undefined}
        width={metadata.width ?? undefined}
        height={metadata.height ?? undefined}
        loading="lazy"
        onError={() => setFailedSource(src)}
      />
    </span>
  );
}
