import { createFileRoute, redirect } from "@tanstack/react-router";

/** The Crew page is gone: every thread is a chat in the messages sidebar now. */
export const Route = createFileRoute("/_chat/crew")({
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
});
