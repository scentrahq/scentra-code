import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { notchPickReveal, notchPlacement } from "../../window/ScentraNotch.ts";
import { notchPageHtml } from "../../window/scentraNotchPage.ts";
import {
  BUBBLE,
  DockState,
  dockMenuTemplate,
  newAlerts,
  pixelBitmap,
  trayMenuTemplate,
} from "./scentraDock.ts";

const open = (thread: string) => `scentra-dock:${JSON.stringify({ kind: "open", thread })}`;
const dock = {
  summary: "1 need you · 1 at work",
  badge: "1",
  tooltip: "Scentra Code: 1 need you · 1 at work",
  openLabel: "Open Scentra Code",
  quitLabel: "Quit Scentra Code",
  sections: [
    {
      title: "Needs you",
      items: [
        { label: "Morgan · waiting on you", action: open("morgan"), reveal: true, icon: null },
      ],
    },
    { title: "New texts", items: [] },
    {
      title: "Failed jobs",
      items: [
        {
          label: "Sign-up smoke · Theo",
          action: null,
          reveal: false,
          icon: null,
          children: [
            { label: "Run it now", action: "scentra-dock:run", reveal: false, icon: null },
          ],
        },
      ],
    },
  ],
  alerts: ["env:morgan"],
  notch: {
    enabled: true,
    title: "1 need you · 1 at work",
    empty: "All quiet. Nobody needs you.",
    people: [
      {
        id: "env:morgan",
        name: "Morgan",
        job: "Chief of Staff",
        status: "input" as const,
        statusLabel: "Waiting",
        peek: "Morgan needs you",
        icon: null,
        action: open("morgan"),
      },
    ],
    actions: [{ label: "Hire", action: "scentra-dock:hire", reveal: true }],
  },
};
const decode = Schema.decodeUnknownExit(DockState);

describe("Scentra Code's Dock and menu bar menus", () => {
  it("accepts only its own actions and short labels from the window", () => {
    expect(decode(dock)._tag).toBe("Success");
    const foreignAction = {
      ...dock,
      sections: [{ title: null, items: [{ ...dock.sections[0]!.items[0]!, action: "quit" }] }],
    };
    expect(decode(foreignAction)._tag).toBe("Failure");
    expect(decode({ ...dock, badge: "x".repeat(40) })._tag).toBe("Failure");
  });

  it("lists each non-empty section under its title and sends picks back", () => {
    const picked: Array<readonly [string, boolean]> = [];
    const items = dockMenuTemplate(dock, {
      icon: () => undefined,
      pick: (action, reveal) => picked.push([action, reveal]),
    });
    expect(items.map((item) => item.label ?? item.type)).toEqual([
      "1 need you · 1 at work",
      "separator",
      "Needs you",
      "Morgan · waiting on you",
      "separator",
      "Failed jobs",
      "Sign-up smoke · Theo",
    ]);
    expect(items[0]!.enabled).toBe(false);
    items[3]!.click!(undefined as never, undefined, undefined as never);
    const submenu = items[6]!.submenu;
    if (!Array.isArray(submenu)) throw new Error("Expected the failed job to open a submenu");
    expect(submenu.map((item) => item.label)).toEqual(["Run it now"]);
    submenu[0]!.click!(undefined as never, undefined, undefined as never);
    expect(picked).toEqual([
      [open("morgan"), true],
      ["scentra-dock:run", false],
    ]);

    const tray = trayMenuTemplate(dock, items, () => undefined);
    expect(tray.at(0)!.label).toBe("Open Scentra Code");
    expect(tray.at(-1)).toMatchObject({ label: "Quit Scentra Code", role: "quit" });
  });

  it("bounces only for someone who newly needs you", () => {
    expect(newAlerts(null, ["env:morgan"])).toEqual([]);
    expect(newAlerts(new Set(["env:morgan"]), ["env:morgan", "env:theo"])).toEqual(["env:theo"]);
    expect(newAlerts(new Set(["env:morgan"]), [])).toEqual([]);
  });

  it("draws the menu bar bubble as crisp black pixels at 1x and 2x", () => {
    const small = pixelBitmap(BUBBLE, 1);
    const large = pixelBitmap(BUBBLE, 2);
    expect(small.length).toBe(16 * 16 * 4);
    expect(large.length).toBe(32 * 32 * 4);
    const alpha = (bitmap: Buffer, size: number, x: number, y: number) =>
      bitmap[(y * size + x) * 4 + 3];
    expect(alpha(small, 16, 5, 2)).toBe(255);
    expect(alpha(small, 16, 0, 0)).toBe(0);
    expect(alpha(large, 32, 10, 4)).toBe(255);
    expect(alpha(large, 32, 11, 5)).toBe(255);
  });

  it("parks the island on the notch, and centres a plain one on a screen without a notch", () => {
    const notched = notchPlacement({
      bounds: { x: 0, y: 0, width: 1512 },
      workArea: { y: 38 },
    });
    expect(notched).toMatchObject({ notchWidth: 181, barHeight: 38, x: 476, y: 0 });
    const plain = notchPlacement({ bounds: { x: 1512, y: 0, width: 1920 }, workArea: { y: 25 } });
    expect(plain).toMatchObject({ notchWidth: 0, barHeight: 25, x: 1512 + 680, y: 0 });
  });

  it("opens only what the island offered, revealing the window for chats", () => {
    expect(notchPickReveal(dock.notch, open("morgan"))).toBe(true);
    expect(notchPickReveal(dock.notch, "scentra-dock:hire")).toBe(true);
    expect(notchPickReveal(dock.notch, open("someone-else"))).toBeNull();
    expect(notchPickReveal(dock.notch, "open-settings")).toBeNull();
    expect(notchPickReveal(null, open("morgan"))).toBeNull();
  });

  it("locks the island page down and writes names only as text", () => {
    const html = notchPageHtml({ notchWidth: 181, barHeight: 38 });
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("--notch: 181px; --bar: 38px;");
    expect(html).not.toContain("innerHTML");
  });
});
