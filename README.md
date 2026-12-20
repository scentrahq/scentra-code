<p align="center">
  <a href="https://scentrahq.github.io/scentra-code/">
    <img src="./assets/prod/scentra-black-web-icon-192x192.png" width="80" height="80" alt="Scentra Code logo" />
  </a>
</p>

<h1 align="center">Scentra Code</h1>

<p align="center">One desktop app for all your coding agents.</p>

<p align="center">
  <a href="https://scentrahq.github.io/scentra-code/"><strong>Download for Mac</strong></a> ·
  <a href="https://github.com/scentrahq/scentra-code/releases/latest">Releases</a> ·
  <a href="./docs/README.md">Docs</a>
</p>

Scentra Code runs the coding agents already on your computer (Claude Code, Codex, OpenCode and any [ACP](./docs/user/providers-acp.md) agent) and gives them one fast interface: threads per project, a git worktree per task, diffs you can review and commit, a built-in terminal and browser preview, and a Crew view where your agents show up as teammates.

## Install

**One line (macOS):**

```bash
curl -fsSL https://scentrahq.github.io/scentra-code/install.sh | bash
```

**Or download the app:** grab the `.dmg` for [Apple Silicon](https://github.com/scentrahq/scentra-code/releases/latest/download/Scentra-Code-arm64.dmg) or [Intel](https://github.com/scentrahq/scentra-code/releases/latest/download/Scentra-Code-x64.dmg), open it, and drag Scentra Code to Applications.

> Builds are not notarized by Apple yet. If macOS says the app can't be opened, right-click Scentra Code in Applications and choose **Open** once. The install script above handles this for you.

### Sign in to an agent

Scentra Code needs at least one agent that is installed and signed in. For example, install [Claude Code](https://claude.com/product/claude-code) and run `claude auth login`, or install the [Codex CLI](https://developers.openai.com/codex/cli) and run `codex login`. Scentra Code uses your own subscriptions; it never resells tokens.

## What you get

- **Every agent in one place.** Switch models in the middle of a thread, or let one agent hand work to another.
- **Git built in.** Each thread can work in its own worktree. Review the diff, then commit, push and open a pull request.
- **Crew.** See what every agent is doing at a glance, with names, roles and pixel avatars.
- **Private by default.** No analytics are sent anywhere unless you turn them on yourself.
- **Open source.** MIT licensed.

## Build from source

Requirements: macOS, [Vite+](https://viteplus.dev) (`vp`), Node 26 and pnpm 12 (Vite+ installs both).

```bash
git clone https://github.com/scentrahq/scentra-code.git
cd scentra-code
vp i
vp run dev:desktop              # run the desktop app with live reload
vp run dist:desktop:dmg:arm64   # build a .dmg into release/
```

## Contributing

Bug reports and small, focused pull requests are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

MIT, see [LICENSE](./LICENSE). Scentra Code is built on MIT-licensed open-source code; the original copyright notices are kept in [LICENSE](./LICENSE) as the license requires. Third-party notices are in [third-party-licenses](./third-party-licenses).

© 2026 Scentra LLC
