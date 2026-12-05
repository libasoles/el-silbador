import { useEffect, type RefObject } from "react";
import { mountRhymeTips } from "../app/metrica/rhymeTips";

const esc = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const familyClass = (family: string) => (family === "—" ? "fam-free" : `fam-${family}`);

/** The same rhyme-badge explanation the Métrica pages show: on hover, or on tap without a mouse. */
export function useRhymeTips(container: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const list = container.current;
    if (!list) return;
    const controller = new AbortController();
    const listen = (target: EventTarget, type: string, handler: EventListener, options: AddEventListenerOptions = {}) =>
      target.addEventListener(type, handler, { ...options, signal: controller.signal });
    // The tip lives outside the song so it never becomes part of the editable lyric.
    const hide = mountRhymeTips(document.body, list, { esc, familyClass, listen });
    return () => {
      hide();
      controller.abort();
    };
  }, [container]);
}
