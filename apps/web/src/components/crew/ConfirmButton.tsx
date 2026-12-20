import { useRef, useState, type ReactNode } from "react";

import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";

/** How long a confirm button stays armed after the first click. */
const CONFIRM_WINDOW_MS = 3500;

/**
 * Starts an agent only on a second click, so a stray click never sets work off. The first click
 * arms it and swaps the label to the confirm wording; it disarms on blur or after a few seconds.
 */
export function ConfirmButton(props: {
  readonly label: string;
  readonly confirmLabel: string;
  readonly icon: ReactNode;
  readonly busy: boolean;
  readonly onConfirm: () => void;
  readonly size?: "xs" | "sm";
  readonly className?: string;
}) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<number | null>(null);
  const disarm = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setArmed(false);
  };
  return (
    <Button
      size={props.size ?? "xs"}
      variant={armed ? "default" : "outline"}
      disabled={props.busy}
      aria-busy={props.busy}
      className={props.className}
      onBlur={disarm}
      onClick={() => {
        if (armed) {
          disarm();
          props.onConfirm();
          return;
        }
        setArmed(true);
        timer.current = window.setTimeout(disarm, CONFIRM_WINDOW_MS);
      }}
    >
      {props.busy ? <Spinner /> : props.icon}
      {armed ? props.confirmLabel : props.label}
    </Button>
  );
}
