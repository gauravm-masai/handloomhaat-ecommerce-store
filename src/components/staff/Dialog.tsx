"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

/** A native modal dialog: it traps focus, closes on Escape and gives focus back to what opened it. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-panel border border-parchment bg-ivory p-6 text-ink shadow-float backdrop:bg-peacock/60 sm:p-8"
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 id={heading} className="type-section break-words text-peacock">
          {title}
        </h2>
        <button type="button" aria-label="Close" onClick={onClose} className="flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-sage">
          <Icon name="close" />
        </button>
      </div>
      <div className="flex flex-col gap-4 break-words">{children}</div>
    </dialog>
  );
}
