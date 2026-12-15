// Ripple Rogue — shared layout helpers for the renderer.

export const pad = (app) => app.safe || { top: 0, right: 0, bottom: 0, left: 0 };

export function pauseRect(app) {
  const s = 36 * app.S;
  const safe = pad(app);
  return { x: app.W - 16 * app.S - safe.right - s, y: 12 * app.S + safe.top, w: s, h: s };
}
