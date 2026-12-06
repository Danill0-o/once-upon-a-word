// Measure the areas covered by fixed chrome as controls wrap or change.
export function observeReaderLayout({ root, header, toolbar, dock, viewport = window }) {
  function obstruction(element, position, edge) {
    const style = viewport.getComputedStyle(element);
    if (style.display === 'none' || style.position !== position) return 0;
    const height = element.getBoundingClientRect().height;
    return height ? Math.ceil(height + (Number.parseFloat(style[edge]) || 0)) : 0;
  }

  function measure() {
    return {
      top: Math.max(obstruction(header, 'sticky', 'top'), obstruction(toolbar, 'sticky', 'top')),
      bottom: obstruction(dock, 'fixed', 'bottom')
    };
  }

  function update() {
    const { top, bottom } = measure();
    root.style.setProperty('--reader-top-chrome', top + 'px');
    root.style.setProperty('--reader-bottom-chrome', bottom + 'px');
  }

  if (viewport.ResizeObserver) {
    const observer = new viewport.ResizeObserver(update);
    for (const element of [header, toolbar, dock]) observer.observe(element);
  }
  viewport.addEventListener('resize', update, { passive: true });
  update();
  return { measure, update };
}
