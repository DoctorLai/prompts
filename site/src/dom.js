/** Small DOM helpers. All text is inserted as text nodes, never as HTML. */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Icon shapes on a 24×24 grid, stroked. `{d, fill: true}` paths are filled instead. */
const ICONS = {
  images: [
    'M7 3h12a2 2 0 0 1 2 2v12',
    'M3 9a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  ],
  heart: [
    'M12 20.5C9 18.5 3 14 3 8.8 3 6 5 4 7.6 4c1.8 0 3.3 1 4.4 2.6C13.1 5 14.6 4 16.4 4 19 4 21 6 21 8.8c0 5.2-6 9.7-9 11.7z',
  ],
  share: ['M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7', 'M16 6l-4-4-4 4', 'M12 2v13'],
  link: [
    'M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5',
    'M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5',
  ],
  sun: [
    'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 1 0 0-9z',
    'M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77',
  ],
  moon: ['M20.5 14.1A8.5 8.5 0 1 1 9.9 3.5a6.6 6.6 0 0 0 10.6 10.6z'],
  auto: ['M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z', { d: 'M12 3a9 9 0 0 1 0 18z', fill: true }],
  coffee: [
    'M4 8h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z',
    'M16 9.5h1.5a2.5 2.5 0 0 1 0 5H16',
    'M8 2.5V5M12 2.5V5M4 21h12',
  ],
  comment: ['M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
};

/** @param {keyof typeof ICONS} name */
export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  for (const shape of ICONS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', typeof shape === 'string' ? shape : shape.d);
    if (shape.fill) path.setAttribute('fill', 'currentColor');
    svg.append(path);
  }
  return svg;
}

/**
 * Create an element. `props` keys: `class`, `text`, `dataset`, `on<Event>` handlers, `hidden`,
 * anything else becomes an attribute (null/false values are skipped).
 * @param {string} tag
 * @param {Record<string, unknown>} [props]
 * @param {...(Node | string | number | null | undefined | false | Array<Node | string>)} children
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') element.className = String(value);
    else if (key === 'text') element.textContent = String(value);
    else if (key === 'dataset') Object.assign(element.dataset, value);
    else if (key === 'hidden') element.hidden = Boolean(value);
    else if (key.startsWith('on') && typeof value === 'function') {
      element.addEventListener(key.slice(2).toLowerCase(), value);
    } else element.setAttribute(key, value === true ? '' : String(value));
  }
  element.append(
    ...children
      .flat()
      .filter((c) => c !== null && c !== undefined && c !== false)
      .map((c) => (typeof c === 'number' ? String(c) : c)),
  );
  return element;
}

/**
 * Replace an element's children, skipping null / undefined / false (the native
 * replaceChildren would insert them as the text "null").
 * @param {Element} element
 * @param {...(Node | string | null | undefined | false)} children
 */
export function fill(element, ...children) {
  element.replaceChildren(...children.filter((c) => c !== null && c !== undefined && c !== false));
}

/**
 * Render `text` with <mark> around the given [start, end) ranges.
 * @param {string} text
 * @param {[number, number][]} ranges sorted, non-overlapping
 */
export function highlight(text, ranges = []) {
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (start > cursor) fragment.append(text.slice(cursor, start));
    fragment.append(h('mark', { text: text.slice(start, end) }));
    cursor = end;
  }
  if (cursor < text.length) fragment.append(text.slice(cursor));
  return fragment;
}

/**
 * Copy text to the clipboard, falling back to execCommand where the async API is unavailable
 * (e.g. plain http on a LAN address). `container` must not be inert, so pass the open dialog.
 * @returns {Promise<boolean>}
 */
export async function copyText(text, container = document.body) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = h('textarea', { readonly: true, class: 'clipboard-helper' });
    area.value = text;
    container.append(area);
    area.select();
    let copied;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    area.remove();
    return copied;
  }
}

let toastTimer;

/** Show a short message. The toast is a popover so it stays visible above modal dialogs. */
export function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  if (typeof toast.showPopover === 'function') {
    if (toast.matches(':popover-open')) toast.hidePopover();
    toast.showPopover();
  } else {
    toast.hidden = false;
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (typeof toast.hidePopover === 'function' && toast.matches(':popover-open')) {
      toast.hidePopover();
    } else {
      toast.hidden = true;
    }
  }, 2400);
}

/** True when keyboard shortcuts should be ignored because the user is typing. */
export function isTypingTarget(target) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}
