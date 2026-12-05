export function mountRhymeTips(
  root: HTMLElement,
  list: HTMLElement,
  options: {
    esc: (text: string) => string;
    familyClass: (family: string) => string;
    listen: (target: EventTarget, type: string, handler: EventListener, options?: AddEventListenerOptions) => void;
    message?: (badge: HTMLElement) => string | null;
  },
): () => void;
