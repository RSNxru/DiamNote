import { useEffect, useState } from "react";
import { parseImageMetadata } from "@/application/image-metadata";
import { attachmentRepository } from "@/lib/repositories";

type MarkdownImageProps = {
  src?: string | undefined;
  alt?: string | undefined;
  title?: string | undefined;
};

const remoteImagePattern = /^https?:\/\//i;

type LocalImageState = {
  src: string;
  dataUrl: string | null;
  failed: boolean;
};

export function MarkdownImage({ src, alt = "", title }: MarkdownImageProps) {
  const [localImage, setLocalImage] = useState<LocalImageState | null>(null);
  const isLocal = src?.startsWith("/assets/") ?? false;
  const metadata = parseImageMetadata(title);

  useEffect(() => {
    if (!src || !isLocal) return;
    let active = true;
    void attachmentRepository
      .readImage(src)
      .then((dataUrl) => {
        if (active) setLocalImage({ src, dataUrl, failed: false });
      })
      .catch(() => {
        if (active) setLocalImage({ src, dataUrl: null, failed: true });
      });
    return () => {
      active = false;
    };
  }, [isLocal, src]);

  const currentLocalImage = localImage?.src === src ? localImage : null;
  const localSource = currentLocalImage?.dataUrl ?? null;
  const loadFailed = currentLocalImage?.failed ?? false;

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
