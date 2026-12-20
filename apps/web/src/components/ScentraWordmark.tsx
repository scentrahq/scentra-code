import type { SVGProps } from "react";

import { AppLogoMark } from "./AppLogoMark";

/** The Scentra mark, drawn in the current text colour. */
export function ScentraWordmark(props: SVGProps<SVGSVGElement>) {
  return <AppLogoMark {...props} />;
}
