import { createFileRoute } from "@tanstack/react-router";

import { ReviewPage } from "../components/review/ReviewPage";
import { reviewSearchFromUrl } from "../components/review/reviewSearch";

export const Route = createFileRoute("/_chat/review")({
  validateSearch: reviewSearchFromUrl,
  component: ReviewPage,
});
