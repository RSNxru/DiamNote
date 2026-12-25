import { useState, type ReactNode } from "react";
import { Modal } from "@/components/common/Modal";

type ConfirmModalProps = {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<unknown> | void;
  onClose: () => void;
};

export function ConfirmModal({
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  const [isWorking, setIsWorking] = useState(false);
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="ghost-button" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="danger-button"
            type="button"
            disabled={isWorking}
            onClick={async () => {
              setIsWorking(true);
              await onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="leading-relaxed text-muted">{children}</div>
    </Modal>
  );
}
