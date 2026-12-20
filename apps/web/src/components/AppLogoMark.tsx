import type { SVGProps } from "react";

const SCENTRA_S_PATH =
  "M22.53 -21.79A24.3 20.8 0 1 0 0 6.8A10.7 7.2 0 1 1 -6.76 19.58M14.09 -22.31A17.5 14 0 1 0 0 0A17.5 14 0 1 1 -14.09 22.31M6.76 -19.58A10.7 7.2 0 1 0 0 -6.8A24.3 20.8 0 1 1 -22.53 21.79";

/** Scentra Studio's triple-stroke S, drawn in the current text colour. */
export function AppLogoMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="-26 -26 52 52" xmlns="http://www.w3.org/2000/svg">
      <path
        d={SCENTRA_S_PATH}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="5.6"
      />
    </svg>
  );
}

/**
 * The Scentra app icon in blue: the triple-stroke S glowing on a deep blue squircle, the same
 * shape as scentra.io's icon. Ids are suffixed so several icons can share a page.
 */
export function ScentraBlueIcon(props: SVGProps<SVGSVGElement> & { readonly idSuffix?: string }) {
  const { idSuffix = "brand", ...svgProps } = props;
  const fill = `scentra-blue-fill-${idSuffix}`;
  const glow = `scentra-blue-glow-${idSuffix}`;
  return (
    <svg {...svgProps} viewBox="-50 -50 100 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sc-brand-blue-top)" />
          <stop offset="1" stopColor="var(--sc-brand-blue-bottom)" />
        </linearGradient>
        <filter id={glow} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect x="-46" y="-46" width="92" height="92" rx="27" fill={`url(#${fill})`} />
      <rect
        x="-45"
        y="-45"
        width="90"
        height="90"
        rx="26"
        fill="none"
        stroke="var(--sc-brand-rim)"
        strokeOpacity="0.18"
        strokeWidth="2"
      />
      <g transform="scale(1.22)" filter={`url(#${glow})`}>
        <path
          d={SCENTRA_S_PATH}
          fill="none"
          stroke="var(--sc-brand-glow)"
          strokeLinecap="round"
          strokeWidth="4.2"
        />
      </g>
    </svg>
  );
}
