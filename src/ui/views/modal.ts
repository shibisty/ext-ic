import { h, nextId, trapFocus, focusables } from '../dom';

export interface Modal {
  overlay: HTMLDivElement;
  modal: HTMLDivElement;
  title: HTMLElement;
  close(): void;
}

export interface ModalOptions {
  extraClass?: string;
  /** Called once, however the modal was closed (button, Escape, backdrop). */
  onClose?: () => void;
  /** Backdrop click closes the modal (default true). */
  dismissOnBackdrop?: boolean;
}

const openModals: Modal[] = [];

/**
 * Accessible dialog: role=dialog + aria-modal, labelled by its title,
 * Tab stays inside, focus returns to whatever had it before.
 */
export function openModal(title: string, opts: ModalOptions | string = {}): Modal {
  const o: ModalOptions = typeof opts === 'string' ? { extraClass: opts } : opts;
  const doc = document;
  const previous = doc.activeElement as HTMLElement | null;
  const titleEl = h('h2', { className: 'crop-modal__title', id: nextId('dlg'), textContent: title });
  const modal = h('div', { className: `crop-modal ${o.extraClass ?? ''}`.trim() }, titleEl);
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', titleEl.id);
  modal.tabIndex = -1;
  const overlay = h('div', { className: 'crop-overlay' }, modal);
  let closed = false;
  const m: Modal = {
    overlay,
    modal,
    title: titleEl,
    close() {
      if (closed) return;
      closed = true;
      overlay.remove();
      const i = openModals.indexOf(m);
      if (i !== -1) openModals.splice(i, 1);
      if (previous?.isConnected) previous.focus();
      o.onClose?.();
    },
  };
  overlay.addEventListener('click', (e) => { if (e.target === overlay && o.dismissOnBackdrop !== false) m.close(); });
  overlay.addEventListener('keydown', (e) => trapFocus(modal, e));
  doc.body.appendChild(overlay);
  openModals.push(m);
  queueMicrotask(() => { if (!modal.contains(doc.activeElement)) (focusables(modal)[0] ?? modal).focus(); });
  return m;
}

export function hasOpenModal(): boolean {
  return openModals.length > 0;
}

/** Closes the top-most modal; returns false if none was open. */
export function closeTopModal(): boolean {
  const m = openModals[openModals.length - 1];
  if (!m) return false;
  m.close();
  return true;
}

/**
 * In-page replacement for window.confirm(), which doesn't work in Firefox
 * popups/sidebars and blocks the page in Chrome.
 */
export function confirmDialog(opts: { title: string; message: string; ok: string; cancel: string }): Promise<boolean> {
  return new Promise((resolve) => {
    let result = false;
    const m = openModal(opts.title, { onClose: () => resolve(result) });
    const ok = h('button', { className: 'btn btn-primary btn-danger', type: 'button', textContent: opts.ok, on: { click: () => { result = true; m.close(); } } });
    const msg = h('p', { className: 'crop-modal__note', id: nextId('dlgd'), textContent: opts.message });
    m.modal.setAttribute('aria-describedby', msg.id);
    m.modal.append(
      msg,
      h('div', { className: 'crop-actions' },
        h('button', { className: 'btn btn-ghost', type: 'button', textContent: opts.cancel, on: { click: () => m.close() } }),
        ok),
    );
    queueMicrotask(() => ok.focus());
  });
}
