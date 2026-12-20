import { createFileRoute } from "@tanstack/react-router";

import { ScentraUpdatesPage } from "../components/scentraUpdates/ScentraUpdatesPage";

export const Route = createFileRoute("/_chat/scentra-updates")({
  component: ScentraUpdatesPage,
});
