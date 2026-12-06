export function createImmersiveMode({ root, enterButton, exitButton, getAnchor, viewport = window }) {
  const isActive = () => root.hasAttribute('data-immersive');

  function setActive(active, { preservePosition = true, focus = true } = {}) {
    if (active === isActive()) return;
    const anchor = preservePosition && viewport.scrollY > 0 ? getAnchor() : null;
    const previousTop = anchor?.getBoundingClientRect().top;
    root.toggleAttribute('data-immersive', active);
    if (anchor) {
      const delta = anchor.getBoundingClientRect().top - previousTop;
      if (delta) viewport.scrollBy({ top: delta, behavior: 'instant' });
    }
    if (focus) (active ? exitButton : enterButton).focus({ preventScroll: true });
  }

  enterButton.addEventListener('click', () => setActive(true));
  exitButton.addEventListener('click', () => setActive(false));
  return { isActive, setActive };
}
