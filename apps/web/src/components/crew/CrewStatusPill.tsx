import { useGT } from "gt-react";

import type { CrewStatus } from "./crewModel";

/** A small dot-and-word pill in the status colour; idle threads show nothing. */
export function CrewStatusPill(props: { readonly status: CrewStatus }) {
  const gt = useGT();
  const label =
    props.status === "input"
      ? gt`Needs you`
      : props.status === "failed"
        ? gt`Failed`
        : props.status === "working"
          ? gt`Working`
          : props.status === "done"
            ? gt`Done`
            : null;
  if (label === null) return null;
  return (
    <span
      data-crew-status={props.status}
      className="sc-crew-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-2xs font-medium"
    >
      <span className="sc-crew-pill-dot size-1.5 rounded-full" />
      {label}
    </span>
  );
}
