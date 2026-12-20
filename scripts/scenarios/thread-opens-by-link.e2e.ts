import { expect } from "e2e";

import { test, WEB } from "./scentra.ts";

test(
  "A seeded thread opens by its link and shows its history",
  WEB,
  async ({ scentra, app, screen }) => {
    const project = await scentra.project("demo");
    const thread = await scentra.thread({
      project,
      title: "Earlier work",
      messages: ["first", "second"],
    });
    await scentra.open(thread);

    await expect(screen.getByText("second fixture turn complete", { exact: false })).toBeVisible();
    await app.screenshot("thread");
  },
);
