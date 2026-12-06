const CONTROL = 'button, a, input, select, textarea, label, summary, [contenteditable], [role="button"], [role="dialog"], .glossary-hit, .settings-panel, .reading-controls, .selection-bar, .immersive-toolbar';
const EDGE = 24;
const MAX_DURATION = 450;
const VERTICAL_TOLERANCE = 44;
const HORIZONTAL_RATIO = 1.8;

// Listen passively so the browser owns scrolling, zooming and text selection.
export function bindPageSwipe(surface, { getPage, onNavigate, viewport = window }) {
  let gesture = null;
  const cancel = () => { gesture = null; };
  const isZoomed = () => (viewport.visualViewport?.scale ?? 1) > 1.01;
  const canTrack = () => (viewport.getSelection()?.isCollapsed ?? true) && !isZoomed();
  const scrolled = start => Math.abs(viewport.scrollY - start.scrollY) > 6;
  const changedPage = start => getPage() !== start.page;

  function start(event) {
    cancel();
    const page = getPage();
    if (!page || event.touches.length !== 1 || !canTrack() || event.target.closest?.(CONTROL)) return;
    const touch = event.touches[0];
    const width = viewport.innerWidth;
    if (touch.clientX <= EDGE || touch.clientX >= width - EDGE) return;
    gesture = {
      page, id: touch.identifier, x: touch.clientX, y: touch.clientY,
      time: event.timeStamp, scrollY: viewport.scrollY,
      distance: Math.max(64, Math.min(96, width * 0.18))
    };
  }

  function move(event) {
    if (!gesture) return;
    if (event.touches.length !== 1 || !canTrack() || changedPage(gesture) || scrolled(gesture)) {
      cancel();
      return;
    }
    const touch = event.touches[0];
    const dx = Math.abs(touch.clientX - gesture.x);
    const dy = Math.abs(touch.clientY - gesture.y);
    if (touch.identifier !== gesture.id || dy > VERTICAL_TOLERANCE || (dy > 14 && dy >= dx)) cancel();
  }

  function end(event) {
    const start = gesture;
    cancel();
    if (!start || event.touches.length || !canTrack() || changedPage(start) || scrolled(start)
        || event.timeStamp - start.time > MAX_DURATION) return;
    const touch = Array.from(event.changedTouches).find(item => item.identifier === start.id);
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    if (Math.abs(dx) >= start.distance && dy <= VERTICAL_TOLERANCE && Math.abs(dx) >= dy * HORIZONTAL_RATIO) {
      onNavigate(dx > 0 ? 1 : -1);
    }
  }

  surface.addEventListener('touchstart', start, { passive: true });
  surface.addEventListener('touchmove', move, { passive: true });
  surface.addEventListener('touchend', end, { passive: true });
  surface.addEventListener('touchcancel', cancel, { passive: true });
  const syncZoom = () => surface.toggleAttribute('data-page-swipe', !isZoomed());
  syncZoom();
  viewport.visualViewport?.addEventListener('resize', syncZoom, { passive: true });
}
