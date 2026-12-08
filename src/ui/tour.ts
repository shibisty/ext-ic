/**
 * Screen tour: dims the page, cuts a "hole" around one control at a time
 * and shows a card next to it.
 *
 * Keyboard: → / Enter — next, ← — back (mirrored in RTL), Esc — leave. Tab stays inside the
 * card. Steps whose target is missing or hidden (e.g. the side-panel button
 * inside the side panel) are skipped, so one step list fits every view.
 */
import { h, nextId, trapFocus } from './dom';
import type { MessageKey, Translator } from '../i18n';

export interface TourStep {
  id: string;
  /** CSS selector; the first visible match is highlighted. */
  target: string;
  title: MessageKey;
  text: MessageKey;
}

export const TOUR_STEPS: readonly TourStep[] = [
  { id: 'add', target: '#btn-add-files', title: 'tourAddTitle', text: 'tourAddText' },
  { id: 'format', target: '.quick-bar .field:first-child', title: 'tourFormatTitle', text: 'tourFormatText' },
  { id: 'profile', target: '.quick-bar .field:last-child', title: 'tourProfileTitle', text: 'tourProfileText' },
  { id: 'convert', target: '.queue-toolbar', title: 'tourConvertTitle', text: 'tourConvertText' },
  { id: 'queue', target: '#queue-list', title: 'tourQueueTitle', text: 'tourQueueText' },
  { id: 'tabs', target: '#tabbar', title: 'tourTabsTitle', text: 'tourTabsText' },
  { id: 'panels', target: '#btn-open-tab, #btn-sidepanel', title: 'tourPanelsTitle', text: 'tourPanelsText' },
  { id: 'settings', target: '#btn-settings', title: 'tourSettingsTitle', text: 'tourSettingsText' },
  { id: 'engine', target: '.app-footer', title: 'tourEngineTitle', text: 'tourEngineText' },
  { id: 'help', target: '#btn-tour', title: 'tourHelpTitle', text: 'tourHelpText' },
];

export interface TourOptions {
  t: Translator;
  steps?: readonly TourStep[];
  /** completed = reached the last step and pressed Finish. */
  onEnd?: (completed: boolean) => void;
  /** Overridable for tests (jsdom has no layout). */
  isVisible?: (el: Element) => boolean;
}

const PAD = 6;
const GAP = 10;
const MARGIN = 8;

export function defaultIsVisible(el: Element): boolean {
  return el.getClientRects().length > 0 && !el.closest('[hidden]');
}

/** Card placement: below the target if it fits, else above, else clamped. Pure for tests. */
export function placeCard(
  target: { top: number; bottom: number; left: number; right?: number },
  card: { width: number; height: number },
  viewport: { width: number; height: number },
  rtl = false,
): { top: number; left: number } {
  let top: number;
  if (target.bottom + GAP + card.height <= viewport.height - MARGIN) top = target.bottom + GAP;
  else if (target.top - GAP - card.height >= MARGIN) top = target.top - GAP - card.height;
  else top = Math.max(MARGIN, viewport.height - card.height - MARGIN);
  // Align with the target's start edge: left in LTR, right in RTL.
  const start = rtl ? (target.right ?? target.left + card.width) - card.width : target.left;
  const left = Math.min(Math.max(MARGIN, start), Math.max(MARGIN, viewport.width - card.width - MARGIN));
  return { top, left };
}

export class Tour {
  private readonly doc: Document;
  private readonly steps: TourStep[];
  private index = -1;
  private root: HTMLElement | null = null;
  private hole!: HTMLElement;
  private card!: HTMLElement;
  private titleEl!: HTMLElement;
  private textEl!: HTMLElement;
  private counter!: HTMLElement;
  private backBtn!: HTMLButtonElement;
  private nextBtn!: HTMLButtonElement;
  private previousFocus: HTMLElement | null = null;
  private readonly onKey = (e: KeyboardEvent) => this.handleKey(e);
  private readonly onResize = () => this.position();

  constructor(doc: Document, private readonly opts: TourOptions) {
    this.doc = doc;
    const visible = opts.isVisible ?? defaultIsVisible;
    // Resolve the list once: hidden targets (other view, empty state…) are skipped up front.
    this.steps = (opts.steps ?? TOUR_STEPS).filter((s) => {
      const el = this.findTarget(s, visible);
      return !!el;
    });
    this.isVisible = visible;
  }

  private readonly isVisible: (el: Element) => boolean;

  get active(): boolean { return !!this.root; }
  private get rtl(): boolean { return this.doc.documentElement.dir === 'rtl'; }
  get stepIds(): string[] { return this.steps.map((s) => s.id); }
  get currentId(): string | null { return this.steps[this.index]?.id ?? null; }

  private findTarget(step: TourStep, visible = this.isVisible): HTMLElement | null {
    return Array.from(this.doc.querySelectorAll<HTMLElement>(step.target)).find((el) => visible(el)) ?? null;
  }

  start(): void {
    if (this.root || !this.steps.length) {
      if (!this.steps.length) this.opts.onEnd?.(false);
      return;
    }
    this.previousFocus = this.doc.activeElement as HTMLElement | null;
    const { t } = this.opts;
    this.titleEl = h('h2', { className: 'tour__title', id: nextId('tour') });
    this.textEl = h('p', { className: 'tour__text', id: nextId('tourd') });
    this.counter = h('div', { className: 'tour__counter' });
    this.backBtn = h('button', { className: 'btn btn-ghost', type: 'button', textContent: t('tourBack'), on: { click: () => this.go(this.index - 1) } });
    this.nextBtn = h('button', { className: 'btn btn-primary', type: 'button', on: { click: () => this.next() } });
    const close = h('button', { className: 'icon-btn tour__close', type: 'button', textContent: '✕', title: t('tourClose'), on: { click: () => this.end(false) } });
    close.setAttribute('aria-label', t('tourClose'));
    this.card = h('div', { className: 'tour__card' },
      h('div', { className: 'tour__head' }, this.counter, close),
      this.titleEl, this.textEl,
      h('div', { className: 'tour__actions' }, this.backBtn, this.nextBtn));
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-modal', 'true');
    this.card.setAttribute('aria-labelledby', this.titleEl.id);
    this.card.setAttribute('aria-describedby', this.textEl.id);
    this.hole = h('div', { className: 'tour__hole' });
    this.hole.setAttribute('aria-hidden', 'true');
    this.root = h('div', { className: 'tour' }, this.hole, this.card);
    this.doc.body.appendChild(this.root);
    this.setInert(true);
    this.doc.addEventListener('keydown', this.onKey, true);
    this.doc.defaultView?.addEventListener('resize', this.onResize);
    this.go(0);
  }

  next(): void {
    if (this.index >= this.steps.length - 1) this.end(true);
    else this.go(this.index + 1);
  }

  back(): void {
    this.go(this.index - 1);
  }

  go(i: number): void {
    if (!this.root || i < 0 || i >= this.steps.length) return;
    this.index = i;
    const step = this.steps[i]!;
    const { t } = this.opts;
    this.titleEl.textContent = t(step.title);
    this.textEl.textContent = t(step.text);
    this.counter.textContent = t('tourStepOf', { n: i + 1, total: this.steps.length });
    this.backBtn.disabled = i === 0;
    this.nextBtn.textContent = i === this.steps.length - 1 ? t('tourFinish') : t('tourNext');
    this.root.dataset.step = step.id;
    this.findTarget(step)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    this.position();
    this.nextBtn.focus();
  }

  end(completed: boolean): void {
    if (!this.root) return;
    this.doc.removeEventListener('keydown', this.onKey, true);
    this.doc.defaultView?.removeEventListener('resize', this.onResize);
    this.root.remove();
    this.root = null;
    this.setInert(false);
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
    this.opts.onEnd?.(completed);
  }

  private setInert(on: boolean): void {
    const app = this.doc.querySelector<HTMLElement>('.app');
    if (!app) return;
    // The page behind the tour must not take focus or clicks.
    app.inert = on;
    if (on) app.setAttribute('aria-hidden', 'true');
    else app.removeAttribute('aria-hidden');
  }

  private position(): void {
    const step = this.steps[this.index];
    const target = step ? this.findTarget(step) : null;
    if (!this.root || !target) return;
    const r = target.getBoundingClientRect();
    Object.assign(this.hole.style, {
      top: `${r.top - PAD}px`,
      left: `${r.left - PAD}px`,
      width: `${r.width + PAD * 2}px`,
      height: `${r.height + PAD * 2}px`,
    });
    const win = this.doc.defaultView!;
    const box = this.card.getBoundingClientRect();
    const pos = placeCard(
      { top: r.top - PAD, bottom: r.bottom + PAD, left: r.left, right: r.right },
      { width: box.width || 300, height: box.height || 160 },
      { width: win.innerWidth, height: win.innerHeight },
      this.rtl,
    );
    this.card.style.top = `${pos.top}px`;
    this.card.style.left = `${pos.left}px`;
  }

  private handleKey(e: KeyboardEvent): void {
    if (!this.root) return;
    const onButton = (e.target as HTMLElement | null)?.tagName === 'BUTTON';
    // "Forward" is the reading direction: → in LTR, ← in RTL.
    const forward = this.rtl ? 'ArrowLeft' : 'ArrowRight';
    const backward = this.rtl ? 'ArrowRight' : 'ArrowLeft';
    switch (e.key) {
      case forward:
        this.next();
        break;
      case backward:
        this.back();
        break;
      case 'Enter':
        if (onButton) return; // the focused button handles its own click
        this.next();
        break;
      case 'Escape':
        this.end(false);
        break;
      case 'Tab':
        trapFocus(this.card, e);
        e.stopPropagation();
        return;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
  }
}
