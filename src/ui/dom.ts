type Child = Node | string | null | undefined | false;
type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], 'style' | 'dataset'>> & {
  style?: Partial<CSSStyleDeclaration>;
  dataset?: Record<string, string>;
  on?: { [E in keyof HTMLElementEventMap]?: (ev: HTMLElementEventMap[E]) => void };
};

/** Tiny hyperscript: h('div', { className: 'x', on: { click } }, child, 'text'). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<K> | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    const { style, dataset, on, ...rest } = props;
    Object.assign(el, rest);
    if (style) Object.assign(el.style, style);
    if (dataset) Object.assign(el.dataset, dataset);
    if (on) for (const [type, fn] of Object.entries(on)) el.addEventListener(type, fn as EventListener);
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

export function q<T extends HTMLElement = HTMLElement>(id: string, root: Document = document): T {
  const el = root.getElementById(id);
  if (!el) throw new Error(`#${id} not found`);
  return el as T;
}

export function qOpt<T extends HTMLElement = HTMLElement>(id: string, root: Document = document): T | null {
  return root.getElementById(id) as T | null;
}

export type SelectOption = [value: string, text: string, disabled?: boolean];

export function option(value: string, text: string, disabled = false): HTMLOptionElement {
  return h('option', { value, textContent: text, disabled });
}

export function select(options: SelectOption[], value: string, onChange?: (v: string) => void): HTMLSelectElement {
  const s = h('select', null, ...options.map(([v, t, d]) => option(v, t, d)));
  s.value = value;
  if (onChange) s.addEventListener('change', () => onChange(s.value));
  return s;
}

let uid = 0;
/** Unique DOM id for label/description wiring. */
export function nextId(prefix = 'ic'): string {
  return `${prefix}-${++uid}`;
}

const LABELABLE = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

/**
 * Label + control(s). When the first control is a form element, the label
 * is tied to it (for=/id) so screen readers announce it and clicking the
 * label focuses the control.
 */
export function field(label: string, ...controls: Child[]): HTMLDivElement {
  const lab = h('label', { textContent: label });
  const first = controls.find((c): c is HTMLElement => c instanceof HTMLElement);
  if (first && LABELABLE.has(first.tagName)) {
    first.id ||= nextId('f');
    lab.htmlFor = first.id;
  }
  return h('div', { className: 'field' }, lab, ...controls);
}

/** All keyboard-focusable descendants, in DOM order. */
export function focusables(root: ParentNode): HTMLElement[] {
  const sel = 'button, [href], input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';
  return Array.from(root.querySelectorAll<HTMLElement>(sel)).filter((el) => !(el as HTMLButtonElement).disabled && !el.closest('[hidden]'));
}

/** Keeps Tab / Shift+Tab inside `root`. Returns the listener so it can be removed. */
export function trapFocus(root: HTMLElement, e: KeyboardEvent): void {
  if (e.key !== 'Tab') return;
  const items = focusables(root);
  if (!items.length) { e.preventDefault(); return; }
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const active = root.ownerDocument.activeElement;
  if (e.shiftKey && (active === first || !root.contains(active))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (active === last || !root.contains(active))) { e.preventDefault(); first.focus(); }
}
