import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tour, placeCard, type TourStep } from '../../src/ui/tour';
import { translator } from '../../src/i18n';

const STEPS: TourStep[] = [
  { id: 'a', target: '#a', title: 'tourAddTitle', text: 'tourAddText' },
  { id: 'missing', target: '#nope', title: 'tourFormatTitle', text: 'tourFormatText' },
  { id: 'hidden', target: '#hidden', title: 'tourProfileTitle', text: 'tourProfileText' },
  { id: 'b', target: '#b', title: 'tourHelpTitle', text: 'tourHelpText' },
];

function mount(onEnd = vi.fn()) {
  document.body.innerHTML = '<div class="app"><button id="a">A</button><div hidden><span id="hidden">x</span></div><button id="b">B</button><button id="outside">O</button></div>';
  const outside = document.getElementById('outside')!;
  outside.focus();
  const tour = new Tour(document, { t: translator('en'), steps: STEPS, onEnd, isVisible: (el) => !el.closest('[hidden]') });
  return { tour, onEnd, outside };
}
const key = (k: string, target: EventTarget = document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const card = () => document.querySelector<HTMLElement>('.tour__card')!;

afterEach(() => { document.body.innerHTML = ''; });

describe('Tour', () => {
  it('skips steps whose target is missing or hidden', () => {
    const { tour } = mount();
    expect(tour.stepIds).toEqual(['a', 'b']);
  });

  it('is an accessible modal dialog that blocks the page behind it', () => {
    const { tour } = mount();
    tour.start();
    expect(card().getAttribute('role')).toBe('dialog');
    expect(card().getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(card().getAttribute('aria-labelledby')!)!.textContent).toBe('Add images');
    expect(document.querySelector('.app')!.getAttribute('aria-hidden')).toBe('true');
    expect(document.activeElement?.textContent).toBe('Next');
    expect(card().textContent).toContain('Step 1 of 2');
  });

  it('keyboard: → next, ← back, Enter on the last step finishes', () => {
    const { tour, onEnd, outside } = mount();
    tour.start();
    key('ArrowRight');
    expect(tour.currentId).toBe('b');
    expect(card().textContent).toContain('Finish');
    key('ArrowLeft');
    expect(tour.currentId).toBe('a');
    key('ArrowRight');
    key('Enter'); // body has focus → Enter acts as "next"
    expect(onEnd).toHaveBeenCalledWith(true);
    expect(document.querySelector('.tour')).toBeNull();
    expect(document.querySelector('.app')!.hasAttribute('aria-hidden')).toBe(false);
    expect(document.activeElement).toBe(outside); // focus restored
  });

  it('Esc leaves early and the key does not reach the page', () => {
    const { tour, onEnd } = mount();
    const pageHandler = vi.fn();
    document.addEventListener('keydown', pageHandler);
    tour.start();
    key('Escape');
    expect(onEnd).toHaveBeenCalledWith(false);
    expect(pageHandler).not.toHaveBeenCalled();
    document.removeEventListener('keydown', pageHandler);
  });

  it('Tab is trapped inside the card', () => {
    const { tour } = mount();
    tour.start();
    tour.go(1); // Back is enabled on step 2
    const buttons = Array.from(card().querySelectorAll('button'));
    buttons.at(-1)!.focus();
    key('Tab', buttons.at(-1)!);
    expect(document.activeElement).toBe(buttons[0]);
  });

  it('with no visible steps it ends immediately', () => {
    document.body.innerHTML = '<div class="app"></div>';
    const onEnd = vi.fn();
    new Tour(document, { t: translator('en'), steps: STEPS, onEnd, isVisible: () => false }).start();
    expect(onEnd).toHaveBeenCalledWith(false);
    expect(document.querySelector('.tour')).toBeNull();
  });
});

describe('placeCard', () => {
  const card = { width: 300, height: 150 };
  const vp = { width: 380, height: 600 };
  it('below the target when it fits', () => {
    expect(placeCard({ top: 40, bottom: 80, left: 20 }, card, vp)).toEqual({ top: 90, left: 20 });
  });
  it('above when there is no room below', () => {
    expect(placeCard({ top: 500, bottom: 560, left: 20 }, card, vp)).toEqual({ top: 340, left: 20 });
  });
  it('clamped into the viewport otherwise', () => {
    expect(placeCard({ top: 100, bottom: 560, left: 200 }, card, vp)).toEqual({ top: 442, left: 72 });
  });
});

describe('right-to-left', () => {
  afterEach(() => { document.documentElement.dir = ''; });

  it('← is "next" and → is "back" in RTL', () => {
    document.documentElement.dir = 'rtl';
    const { tour } = mount();
    tour.start();
    key('ArrowLeft');
    expect(tour.currentId).toBe('b');
    key('ArrowRight');
    expect(tour.currentId).toBe('a');
    tour.end(false);
  });

  it('the card aligns with the target\'s right edge', () => {
    expect(placeCard({ top: 40, bottom: 80, left: 300, right: 360 }, { width: 300, height: 150 }, { width: 380, height: 600 }, true))
      .toEqual({ top: 90, left: 60 });
    // clamped at the left margin when the target is narrow and near the left
    expect(placeCard({ top: 40, bottom: 80, left: 10, right: 40 }, { width: 300, height: 150 }, { width: 380, height: 600 }, true).left).toBe(8);
  });
});
