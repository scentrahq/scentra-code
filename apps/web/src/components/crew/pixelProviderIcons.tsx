import type { Icon } from "../Icons";
import { cn } from "~/lib/utils";

/**
 * Model and provider marks redrawn as 11×11 pixel art, to match the crew's retro avatars.
 * Letters pick colours from each icon's palette; `k` is the text colour.
 */
type Palette = Record<string, string>;

function pixelIcon(rows: ReadonlyArray<string>, palette: Palette, label: string): Icon {
  const width = Math.max(...rows.map((row) => row.length));
  const offsetY = (width - rows.length) / 2;
  const cells = rows.flatMap((row, y) =>
    [...row].flatMap((code, x) =>
      code === "."
        ? []
        : [{ x, y: y + offsetY, fill: code === "k" ? "currentColor" : palette[code] }],
    ),
  );
  const PixelIcon: Icon = ({ className, ...props }) => (
    <svg
      {...props}
      viewBox={`0 0 ${width} ${width}`}
      shapeRendering="crispEdges"
      className={cn("shrink-0", className)}
    >
      {cells.map((cell) => (
        <rect
          key={`${cell.x}:${cell.y}`}
          x={cell.x}
          y={cell.y}
          width={1}
          height={1}
          fill={cell.fill ?? "currentColor"}
        />
      ))}
    </svg>
  );
  PixelIcon.displayName = label;
  return PixelIcon;
}

/** Claude's starburst: Opus, Sonnet and Haiku. */
export const PixelClaude = pixelIcon(
  [
    ".....o.....",
    ".o...o...o.",
    "..o..o..o..",
    "...o.o.o...",
    "....HHH....",
    "ooooHHHoooo",
    "....HHH....",
    "...d.o.d...",
    "..d..o..d..",
    ".d...o...d.",
    ".....o.....",
  ],
  { o: "#d97757", H: "#f6b08f", d: "#b4553a" },
  "PixelClaude",
);

/** OpenAI's models, Codex and GPT: a ringed aperture. */
export const PixelOpenAI = pixelIcon(
  [
    "...kkkkk...",
    "..k.....k..",
    ".k..kkk..k.",
    "k..k...k..k",
    "k.k.....k.k",
    "k.k..k..k.k",
    "k.k.....k.k",
    "k..k...k..k",
    ".k..kkk..k.",
    "..k.....k..",
    "...kkkkk...",
  ],
  {},
  "PixelOpenAI",
);

/** Gemini and Antigravity: a four-point star from blue to violet. */
export const PixelGemini = pixelIcon(
  [
    ".....b.....",
    ".....b.....",
    "....bbb....",
    "...bbbbb...",
    "..bbbwbbb..",
    "bbbbwwwpppp",
    "..pppwppp..",
    "...ppppp...",
    "....ppp....",
    ".....p.....",
    ".....p.....",
  ],
  { b: "#4f8cff", p: "#9b72ff", w: "#e4ecff" },
  "PixelGemini",
);

/** OpenRouter: two routes crossing. */
export const PixelOpenRouter = pixelIcon(
  [
    "......k....",
    "......kk...",
    "kkkkkkkkk..",
    "......kk...",
    "......k....",
    "...........",
    "....k......",
    "...kk......",
    "..kkkkkkkkk",
    "...kk......",
    "....k......",
  ],
  {},
  "PixelOpenRouter",
);

/** Ollama's llama. */
export const PixelOllama = pixelIcon(
  [
    "..k.....k..",
    ".k.k...k.k.",
    ".k.kkkkk.k.",
    ".k.......k.",
    "k..k...k..k",
    "k.........k",
    "k...kkk...k",
    "k..k.k.k..k",
    "k...kkk...k",
    ".k.......k.",
    "..kkkkkkk..",
  ],
  {},
  "PixelOllama",
);

/** Anthropic's API: the A. */
export const PixelAnthropic = pixelIcon(
  [
    "....kkk....",
    "...kk.kk...",
    "...kk.kk...",
    "..kk...kk..",
    "..kk...kk..",
    "..kkkkkkk..",
    ".kk.....kk.",
    ".kk.....kk.",
    "kk.......kk",
  ],
  {},
  "PixelAnthropic",
);
