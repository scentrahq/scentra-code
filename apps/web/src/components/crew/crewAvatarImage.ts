import type { CrewLook } from "./crewIdentity";
import { PALETTES, SPRITES, pixels } from "./crewSprites";

const cache = new Map<string, string | null>();

/**
 * An employee's pixel avatar as a 32px PNG data URL, for places outside the page such as the
 * Dock and menu bar menus, which draw it at 16pt. Null where there's no canvas.
 */
export function crewAvatarPng(look: CrewLook): string | null {
  const key = `${look.sprite}:${look.palette}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  let url: string | null = null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = PALETTES[look.palette][3];
      context.beginPath();
      context.roundRect(0, 0, 32, 32, 7);
      context.fill();
      // The sprite sits on a 14-cell grid one cell in from the edge, two pixels a cell.
      for (const cell of pixels(SPRITES[look.sprite], look.palette, 1)) {
        context.fillStyle = cell.fill;
        context.fillRect(2 + cell.x * 2, 2 + cell.y * 2, 2, 2);
      }
      url = canvas.toDataURL("image/png");
    }
  } catch {
    url = null;
  }
  cache.set(key, url);
  return url;
}
