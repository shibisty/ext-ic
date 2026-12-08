/**
 * Polite live region for screen readers. Text is cleared and set on the
 * next frame so repeating the same message is still announced.
 */
export class Announcer {
  private readonly region: HTMLElement;
  private timer: ReturnType<typeof setTimeout> | undefined;
  enabled = true;

  constructor(doc: Document) {
    let region = doc.getElementById('sr-live');
    if (!region) {
      region = doc.createElement('div');
      region.id = 'sr-live';
      region.className = 'visually-hidden';
      region.setAttribute('role', 'status');
      region.setAttribute('aria-live', 'polite');
      region.setAttribute('aria-atomic', 'true');
      doc.body.appendChild(region);
    }
    this.region = region;
  }

  say(text: string): void {
    if (!this.enabled || !text) return;
    clearTimeout(this.timer);
    this.region.textContent = '';
    this.timer = setTimeout(() => { this.region.textContent = text; }, 50);
  }

  get text(): string {
    return this.region.textContent ?? '';
  }
}
