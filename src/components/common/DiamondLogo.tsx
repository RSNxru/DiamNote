import elephantLogo from "@/assets/diamnote-elephant.png";

export function DiamondLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3" aria-label="Diamnote">
      <span className="logo-mark" aria-hidden="true">
        <img
          className={compact ? "logo-image logo-image-compact" : "logo-image"}
          src={elephantLogo}
          alt=""
        />
      </span>
      {!compact && (
        <span className="leading-none">
          <strong className="block text-[1.05rem] tracking-tight text-ink">
            Diamnote
          </strong>
          <small className="mt-1 block text-[0.65rem] uppercase tracking-[0.16em] text-muted">
            Cerebro digital
          </small>
        </span>
      )}
    </div>
  );
}
