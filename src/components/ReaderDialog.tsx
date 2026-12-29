"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import "./reader.css";

export function ReaderDialog({title, close, children}: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const prev = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => { el.close(); document.body.style.overflow = prev; };
  }, []);
  return <dialog className="reader" ref={ref} aria-label={title} onCancel={e => {e.preventDefault();close();}}>
    <header className="sticky top-0 z-10 flex items-center justify-between border-b border-[#ddceb8] bg-[#fbf6ee] px-5 py-3">
      <h2 className="font-editorial text-2xl font-bold">{title}</h2>
      <button type="button" aria-label={"Close " + title} onClick={close} className="quiet"><X size={18}/></button>
    </header>
    <div className="space-y-4 p-4 sm:p-6">{children}</div>
  </dialog>;
}
