"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FieldIcon } from "@/components/field-icon";
import { FieldScene } from "@/components/field-scene";
import { FIELD_THEME } from "@/lib/field-theme";
import id from "@/messages/id.json";

const fields = ["fisika", "kimia", "biologi"] as const;
const control = "btn-playful inline-flex min-h-touch min-w-touch items-center justify-center rounded-full border-2 border-deep-charcoal bg-cloud-white px-3 font-bold";

export function FieldChooser() {
  const [center, setCenter] = useState(1);
  const [preview, setPreview] = useState<(typeof fields)[number] | null>(null);
  const gallery = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!gallery.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(gallery.current);
    return () => observer.disconnect();
  }, []);

  const dialog = useRef<HTMLDialogElement>(null);
  const closeTimer = useRef<number | null>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

  function returnToGallery() {
    if (closeTimer.current !== null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.current?.close();
      return;
    }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => dialog.current?.close(), 340);
  }

  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  function browse(direction: number) {
    setCenter(previous => (previous + direction + fields.length) % fields.length);
  }

  return (
    <section id="bidang" aria-labelledby="bidang-heading" className="mx-auto w-full max-w-6xl scroll-mt-32 px-4 pb-10 pt-6 sm:px-6 sm:py-10">
      <h2 id="bidang-heading" className="text-center font-[family-name:ui-rounded,system-ui,sans-serif] text-3xl font-extrabold sm:text-4xl">{id.home.fieldsHeading}</h2>
      <div ref={gallery} className="field-gallery" data-animate={visible && !preview && !paused ? "" : undefined} onPointerDown={event => {
        dragged.current = false;
        start.current = { x: event.clientX, y: event.clientY };
      }} onPointerCancel={() => { start.current = null; }} onPointerUp={event => {
        if (!start.current) return;
        const dx = event.clientX - start.current.x;
        const dy = event.clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)) {
          dragged.current = true;
          browse(dx < 0 ? 1 : -1);
        }
      }}>
        {fields.map((field, index) => (
          <a key={field} href={`/${field}`} draggable={false} data-page-wipe="off"
            aria-current={index === center ? "true" : undefined}
            data-slot={(index - center + 4) % 3 - 1} aria-haspopup="dialog"
            className={`gallery-tile ${FIELD_THEME[field].fill}`}
            onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setCenter(index); }}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (event.detail && dragged.current) return;
              setCenter(index);
              if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
              closeTimer.current = null;
              setClosing(false);
              setPreview(field);
              event.currentTarget.focus({ preventScroll: true });
              dialog.current?.showModal();
            }}>
            <FieldScene field={field} />
            <span className="gallery-caption"><FieldIcon field={field} className="size-6" />{id.field[field]}</span>
          </a>
        ))}
      </div>
      <div className="mx-auto mt-1 flex w-fit flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl bg-cloud-white px-3 py-2 sm:gap-x-4">
        <button type="button" className={control} aria-label={id.home.previousField} onClick={() => browse(-1)}>←</button>
        <span aria-live="polite" className="min-w-16 text-center font-bold">{id.field[fields[center]]}</span>
        <button type="button" className={control} aria-label={id.home.nextField} onClick={() => browse(1)}>→</button>
        <button type="button" className="min-h-touch px-1 text-sm font-bold underline underline-offset-4 motion-reduce:hidden" onClick={() => setPaused(value => !value)}>
          {paused ? id.home.playScenes : id.home.pauseScenes}
        </button>
      </div>
      <dialog ref={dialog} aria-labelledby="gallery-title" className="gallery-preview"
        data-closing={closing ? "" : undefined}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            returnToGallery();
          }
        }}
        onCancel={event => { event.preventDefault(); returnToGallery(); }}
        onClose={() => {
          if (dialog.current?.open) return;
          if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
          closeTimer.current = null;
          setClosing(false);
          setPreview(null);
        }}>
        {preview && <>
          <div className={`gallery-art ${FIELD_THEME[preview].fill}`}><FieldScene field={preview} /></div>
          <div className="p-5 sm:p-7">
            <h3 id="gallery-title" className="font-display text-3xl font-extrabold">{id.field[preview]}</h3>
            <p className="my-4">{id.fieldIntro[preview]}</p>
            <div className="flex flex-wrap gap-3">
              <button autoFocus type="button" className={control} onClick={returnToGallery}>{id.common.back}</button>
              <Link href={`/${preview}`} data-page-wipe="forward" data-page-wipe-mode="iris" data-page-wipe-tint={FIELD_THEME[preview].tint}
                onClick={event => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) dialog.current?.close(); }}
                className="btn-playful inline-flex min-h-touch items-center rounded-full border-2 border-deep-charcoal bg-science-green px-5 font-bold">{id.home.fieldsCta}</Link>
            </div>
          </div>
        </>}
      </dialog>
    </section>
  );
}
