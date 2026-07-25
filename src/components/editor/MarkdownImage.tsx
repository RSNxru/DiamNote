import { useEffect, useState } from "react";
import { parseImageMetadata } from "@/application/image-metadata";
import { attachmentRepository } from "@/lib/repositories";

type MarkdownImageProps = {
  src?: string | undefined;
  alt?: string | undefined;
  title?: string | undefined;
};

const remoteImagePattern = /^https?:\/\//i;

export function MarkdownImage({ src, alt = "", title }: MarkdownImageProps) {
  const [localSource, setLocalSource] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const isLocal = src?.startsWith("/assets/") ?? false;
  const metadata = parseImageMetadata(title);

  useEffect(() => {
    if (!src || !isLocal) return;
    let active = true;
    setLocalSource(null);
    setLoadFailed(false);
    void attachmentRepository
      .readImage(src)
      .then((dataUrl) => {
        if (active) setLocalSource(dataUrl);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isLocal, src]);

  if (!src || (!isLocal && !remoteImagePattern.test(src))) {
    return (
      <span className="image-fallback">
        Imagen no permitida: {alt || "sin descripción"}
      </span>
    );
  }
  if (isLocal && loadFailed) {
    return (
      <span className="image-fallback">
        No se pudo cargar: {alt || "imagen local"}
      </span>
    );
  }
  if (isLocal && !localSource) {
    return <span className="image-placeholder">Cargando imagen…</span>;
  }
  return (
    <span className={`note-image-frame align-${metadata.align}`}>
      <img
        className="note-image"
        src={isLocal ? (localSource ?? undefined) : src}
        alt={alt}
        title={metadata.originalTitle ?? undefined}
        width={metadata.width ?? undefined}
        height={metadata.height ?? undefined}
        loading="lazy"
      />
    </span>
  );
}
