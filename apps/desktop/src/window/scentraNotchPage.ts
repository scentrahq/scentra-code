/** Where the island sits: the notch's width (0 on a screen without one) and the menu bar height. */
export interface NotchGeometry {
  readonly notchWidth: number;
  readonly barHeight: number;
}

/** The window the island draws in; the island grows inside it, the rest stays click-through. */
export const NOTCH_WINDOW_WIDTH = 560;
export const NOTCH_WINDOW_HEIGHT = 380;

/**
 * The notch island page, Dynamic Island style. Collapsed, it hugs the notch with an avatar on the
 * left and a waiting count or working bars on the right. Hovered, it grows into a black card of
 * who's waiting, stuck, at work or just texted, with quick actions. When someone new needs you or
 * texts you, it drops down for a few seconds with their avatar. Text only goes in by textContent.
 */
export function notchPageHtml(geometry: NotchGeometry): string {
  const notch = Math.max(0, Math.round(geometry.notchWidth));
  const bar = Math.max(24, Math.round(geometry.barHeight));
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>
:root { color-scheme: dark; --notch: ${notch}px; --bar: ${bar}px; --spring: cubic-bezier(.2, 1.2, .32, 1); }
html, body { margin: 0; height: 100%; background: transparent; overflow: hidden; cursor: default;
  font: 500 13px/1.25 -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
  -webkit-user-select: none; user-select: none; -webkit-font-smoothing: antialiased; }
#island { position: absolute; top: 0; left: 50%; transform: translateX(-50%); width: var(--notch);
  height: var(--bar); background: #000; color: #fff; border-radius: 0 0 14px 14px;
  transition: width .5s var(--spring), height .5s var(--spring), border-radius .4s var(--spring), opacity .25s ease;
  box-shadow: 0 0 0 rgba(0,0,0,0); }
#island.hidden { opacity: 0; }
#island::before, #island::after { content: ""; position: absolute; top: 0; width: 10px; height: 10px; }
#island::before { left: -10px; background: radial-gradient(circle at 0 100%, transparent 9.5px, #000 10px); }
#island::after { right: -10px; background: radial-gradient(circle at 100% 100%, transparent 9.5px, #000 10px); }
#island.open { border-radius: 0 0 26px 26px; box-shadow: 0 18px 40px rgba(0,0,0,.45); }
#clip { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; }
.ear { position: absolute; top: 0; height: var(--bar); display: flex; align-items: center; opacity: 0;
  transition: opacity .3s ease .12s; }
#island.compact .ear { opacity: 1; }
#left { left: 12px; gap: 4px; }
#right { right: 12px; justify-content: flex-end; }
.avatar { width: 22px; height: 22px; border-radius: 6px; image-rendering: pixelated; flex: none; }
.avatar.lg { width: 34px; height: 34px; border-radius: 9px; }
.count { min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: 10px;
  display: flex; align-items: center; justify-content: center; font: 700 12px/1 -apple-system, system-ui;
  background: #7c6cff; color: #fff; animation: pulse 2s ease-in-out infinite; }
.count.failed { background: #ff453a; }
@keyframes pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(124,108,255,.55); } 50% { box-shadow: 0 0 0 5px rgba(124,108,255,0); } }
.bars { display: flex; align-items: flex-end; gap: 2px; height: 14px; }
.bars i { width: 3px; border-radius: 2px; background: #30d158; animation: bar 1s ease-in-out infinite; }
.bars i:nth-child(2) { animation-delay: .15s; } .bars i:nth-child(3) { animation-delay: .3s; }
@keyframes bar { 0%, 100% { height: 4px; } 50% { height: 14px; } }
#peek, #panel { position: absolute; left: 0; right: 0; top: var(--bar); opacity: 0; transform: translateY(-6px) scale(.98);
  transition: opacity .25s ease, transform .45s var(--spring); pointer-events: none; }
#island.peeking #peek, #island.open #panel { opacity: 1; transform: none; pointer-events: auto; transition-delay: .08s; }
#peek { display: flex; align-items: center; gap: 10px; padding: 6px 16px 12px; }
#peek .text { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#peek .sub { color: rgba(255,255,255,.55); font-size: 12px; font-weight: 500; }
#panel { padding: 8px 10px 12px; }
.title { padding: 0 8px 6px; color: rgba(255,255,255,.6); font-size: 12px; }
.row { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 14px; cursor: pointer;
  transition: background-color .15s ease; }
.row:hover { background: rgba(255,255,255,.09); }
.who { flex: 1; min-width: 0; }
.name { font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.job { color: rgba(255,255,255,.5); font-size: 12px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chip { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 22px; padding: 0 9px; border-radius: 11px;
  font-size: 11.5px; font-weight: 650; }
.chip.input { background: rgba(124,108,255,.22); color: #b8afff; }
.chip.failed { background: rgba(255,69,58,.2); color: #ff8a80; }
.chip.working { background: rgba(48,209,88,.16); color: #6ee68f; }
.chip.done { background: rgba(10,132,255,.2); color: #79b8ff; }
.chip .bars { height: 10px; } .chip .bars i { width: 2px; }
@keyframes bar-sm { 0%, 100% { height: 3px; } 50% { height: 10px; } }
.chip .bars i { animation-name: bar-sm; }
.empty { padding: 14px 8px; color: rgba(255,255,255,.6); text-align: center; }
.actions { display: flex; gap: 6px; padding: 8px 4px 0; flex-wrap: wrap; }
.action { height: 28px; padding: 0 12px; border-radius: 14px; border: 0; background: rgba(255,255,255,.12); color: #fff;
  font: 600 12px/1 -apple-system, system-ui; cursor: pointer; transition: background-color .15s ease, transform .15s ease; }
.action:hover { background: rgba(255,255,255,.2); transform: translateY(-1px); }
</style></head>
<body><div id="island" class="hidden"><div id="clip">
<div id="left" class="ear"></div><div id="right" class="ear"></div>
<div id="peek"></div><div id="panel"></div>
</div></div>
<script>
(() => {
  const NOTCH = ${notch}, BAR = ${bar}, EAR = 38, OPEN_WIDTH = 440, PEEK_WIDTH = 380;
  const island = document.getElementById("island"), left = document.getElementById("left"),
    right = document.getElementById("right"), peek = document.getElementById("peek"),
    panel = document.getElementById("panel"), api = window.scentraNotch;
  let state = null, open = false, interactive = false, known = null, peeking = null, peekTimer = 0;
  const queue = [];
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls;
    if (text != null) node.textContent = text; return node; };
  const avatar = (person, large) => { if (!person.icon) return el("span", "avatar" + (large ? " lg" : ""));
    const img = el("img", "avatar" + (large ? " lg" : "")); img.src = person.icon; img.alt = ""; return img; };
  const bars = () => { const node = el("span", "bars"); for (let i = 0; i < 3; i++) node.append(el("i")); return node; };
  const urgent = () => (state ? state.people.filter((p) => p.status === "input" || p.status === "failed") : []);
  const working = () => (state ? state.people.filter((p) => p.status === "working") : []);
  const active = () => Boolean(state && state.enabled && state.people.length > 0);

  function setInteractive(value) { if (interactive === value) return; interactive = value; api.setInteractive(value); }

  function layout() {
    island.classList.toggle("open", open);
    island.classList.toggle("peeking", !open && peeking !== null);
    const compact = !open && peeking === null && active();
    island.classList.toggle("compact", compact);
    const enabled = state && state.enabled;
    island.classList.toggle("hidden", !enabled || (!active() && NOTCH === 0 && !open));
    if (open) {
      island.style.width = OPEN_WIDTH + "px";
      island.style.height = BAR + panel.scrollHeight + "px";
    } else if (peeking !== null) {
      island.style.width = Math.max(PEEK_WIDTH, NOTCH + 2 * EAR) + "px";
      island.style.height = BAR + 52 + "px";
    } else {
      island.style.width = (compact ? NOTCH + 2 * EAR : NOTCH) + "px";
      island.style.height = BAR + "px";
    }
  }

  function renderEars() {
    left.replaceChildren(); right.replaceChildren();
    const first = urgent()[0] || working()[0] || state.people[0];
    if (first) left.append(avatar(first, false));
    const need = urgent();
    if (need.length > 0) {
      const count = el("span", "count" + (need.every((p) => p.status === "failed") ? " failed" : ""), String(need.length));
      right.append(count);
    } else if (working().length > 0) right.append(bars());
  }

  function renderPanel() {
    panel.replaceChildren();
    panel.append(el("div", "title", state.title));
    if (state.people.length === 0) panel.append(el("div", "empty", state.empty));
    for (const person of state.people) {
      const row = el("div", "row");
      const who = el("div", "who");
      who.append(el("div", "name", person.name), el("div", "job", person.job));
      const chip = el("span", "chip " + person.status);
      if (person.status === "working") chip.append(bars());
      chip.append(document.createTextNode(person.statusLabel));
      row.append(avatar(person, true), who, chip);
      row.addEventListener("click", () => { api.pick(person.action); close(); });
      panel.append(row);
    }
    if (state.actions.length > 0) {
      const actions = el("div", "actions");
      for (const item of state.actions) {
        const button = el("button", "action", item.label);
        button.addEventListener("click", () => { api.pick(item.action); close(); });
        actions.append(button);
      }
      panel.append(actions);
    }
  }

  function renderPeek() {
    peek.replaceChildren();
    if (peeking === null) return;
    const text = el("div", "text", peeking.peek);
    const box = el("div", "who"); box.append(text, el("div", "sub", peeking.job));
    peek.append(avatar(peeking, true), box);
  }

  function nextPeek() {
    clearTimeout(peekTimer);
    peeking = open ? null : queue.shift() || null;
    renderPeek(); layout();
    if (peeking !== null) peekTimer = setTimeout(nextPeek, 4200);
  }

  function close() { open = false; setInteractive(false); layout(); }

  island.addEventListener("click", (event) => {
    if (peeking !== null && !open && event.target.closest("#peek")) { api.pick(peeking.action); queue.length = 0; nextPeek(); }
  });
  document.addEventListener("mousemove", (event) => {
    const box = island.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom + 2;
    if (inside && !open && state && state.enabled) {
      open = true; queue.length = 0; clearTimeout(peekTimer); peeking = null; renderPeek();
      setInteractive(true); renderPanel(); layout();
    } else if (!inside && open) close();
  });
  document.addEventListener("mouseleave", () => { if (open) close(); });

  api.onState((next) => {
    state = next;
    if (known !== null && state.enabled) {
      for (const person of state.people) {
        const before = known.get(person.id);
        if (person.status !== "working" && before !== person.status) queue.push(person);
      }
      if (queue.length > 3) queue.splice(0, queue.length - 3);
    }
    known = new Map(state.people.map((person) => [person.id, person.status]));
    renderEars();
    if (open) renderPanel();
    if (peeking === null && queue.length > 0) nextPeek(); else layout();
  });
  api.ready();
})();
</script></body></html>`;
}
