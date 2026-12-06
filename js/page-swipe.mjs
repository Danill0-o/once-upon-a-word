const CONTROL = 'button, a, input, select, textarea, label, summary, [contenteditable], [role="button"], [role="dialog"], .glossary-hit, .settings-panel, .reading-controls, .selection-bar, .immersive-toolbar';
const EDGE = 24;
const MAX_DURATION = 550;
const VERTICAL_TOLERANCE = 44;
const HORIZONTAL_RATIO = 1.8;

// Listen passively so the browser owns scrolling, zooming and text selection.
export function bindPageSwipe(surface, { getPage, onNavigate, onDrag, onDragCancel, viewport = window }) {
  let gesture = null;
  const cancel = (committed = false) => {
    if (!committed && gesture?.dragging) onDragCancel?.();
    gesture = null;
  };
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
      time: event.timeStamp, scrollY: viewport.scrollY, dragging: false,
      distance: Math.max(52, Math.min(84, width * 0.16))
    };
  }

  function move(event) {
    if (!gesture) return;
    if (event.touches.length !== 1 || !canTrack() || changedPage(gesture) || scrolled(gesture)) {
      cancel();
      return;
    }
    const touch = event.touches[0];
    const rawDx = touch.clientX - gesture.x;
    const dx = Math.abs(rawDx);
    const dy = Math.abs(touch.clientY - gesture.y);
    if (touch.identifier !== gesture.id || dy > VERTICAL_TOLERANCE || (dy > 14 && dy >= dx)) {
      cancel();
      return;
    }
    if (dx > 10 && dx > dy * 1.35) {
      gesture.dragging = true;
      onDrag?.(rawDx);
    }
  }

  function end(event) {
    const startGesture = gesture;
    if (!startGesture || event.touches.length || !canTrack() || changedPage(startGesture) || scrolled(startGesture)
        || event.timeStamp - startGesture.time > MAX_DURATION) {
      cancel();
      return;
    }
    const touch = Array.from(event.changedTouches).find(item => item.identifier === startGesture.id);
    if (!touch) {
      cancel();
      return;
    }
    const dx = touch.clientX - startGesture.x;
    const dy = Math.abs(touch.clientY - startGesture.y);
    if (Math.abs(dx) >= startGesture.distance && dy <= VERTICAL_TOLERANCE && Math.abs(dx) >= dy * HORIZONTAL_RATIO) {
      cancel(true);
      onNavigate(dx > 0 ? 1 : -1, { fromSwipe: true });
    } else {
      cancel();
    }
  }

  surface.addEventListener('touchstart', start, { passive: true });
  surface.addEventListener('touchmove', move, { passive: true });
  surface.addEventListener('touchend', end, { passive: true });
  surface.addEventListener('touchcancel', () => cancel(), { passive: true });
  const syncZoom = () => surface.toggleAttribute('data-page-swipe', !isZoomed());
  syncZoom();
  viewport.visualViewport?.addEventListener('resize', syncZoom, { passive: true });
}
