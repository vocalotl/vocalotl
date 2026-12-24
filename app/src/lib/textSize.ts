// Marks <html data-large-text> while text is larger than the 16 px the screens are drawn for (a browser's font size
// setting, or text-only zoom). Layouts that need another arrangement then key on it; CSS media queries cannot see it.
export function watchTextSize(): void {
  const root = document.documentElement;
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;left:0;top:0;width:1rem;height:0;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  const set = () =>
    root.toggleAttribute('data-large-text', probe.offsetWidth > 16);
  set();
  new ResizeObserver(set).observe(probe);
}
