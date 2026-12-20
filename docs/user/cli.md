# CLI reference (`scentra`)

The `scentra` command runs and manages Scentra Code servers, background services, remote access, threads, workflows, and diagnostics. Run `scentra --help` or `scentra <command> --help` for full flags.

See [Install Scentra Code](./install.md#command-line) for installation (`curl -fsSL https://scentra.io/install.sh | sh`, `irm https://scentra.io/install.ps1 | iex`, or `npx scentra@latest`).

## Running and connecting

| Command                            | Description                                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `scentra [path]` / `scentra start` | Start a foreground server and open the web app (optionally in a project directory).                                                   |
| `scentra serve`                    | Start the server without opening a browser (`--lan`, `--tailscale-serve`, `--host`, `--port`, `--base-dir`).                          |
| `scentra app [path]`               | Open a directory as a project/thread in the running desktop app.                                                                      |
| `scentra up`                       | Interactive setup for remote access (Scentra Connect and/or LAN) plus background service (`--connect`, `--lan`, `--no-lan`, `--yes`). |
| `scentra connect`                  | Manage Scentra Connect (`scentra connect`, `--for <email>`, `request`, `status`, `login`, `logout`, `link`, `unlink`).                |
| `scentra status`                   | Show how other devices can reach this host (`--json`).                                                                                |
| `scentra pair`                     | Generate a one-time pairing URL / QR code (`--tailscale`, `--scope <scope>`).                                                         |

## Background service and updates

| Command                    | Description                                                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scentra service`          | Manage the background service (`install`, `status`, `restart`, `uninstall`, `protect [--undo]`). See [Background service](./background-service.md). |
| `scentra update [version]` | Update `scentra` and the service (`--channel nightly`, `--allow-downgrade`, `--yes`).                                                               |
| `scentra install`          | Install this version as the `scentra` command. To install the background service, run `scentra service install`.                                    |
| `scentra uninstall`        | Remove the launcher, background service, and downloaded versions (keeps `~/.scentra/userdata` and `service.env`).                                   |

## Threads, projects, and workflows

| Command            | Description                                                                                                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scentra thread`   | Script threads on the host (`start`, `send`, `show`, `configure`, `list`; supports `--wait`, `--json`, `--worktree`, `--provider`, `--model`, `--option`). See [Host scripts](./outside-agents.md#host-scripts-scentra-thread). |
| `scentra project`  | Manage projects on the host (e.g. `scentra project add <path> --track <folder>`).                                                                                                                                               |
| `scentra workflow` | Start and steer durable workflows (`start`, `list`, `show`, `resume`, `cancel`, `questions`, `signal`, `withdraw`, `hooks`, `store`). See [Workflows](./workflows.md).                                                          |

## Environments, auth, themes, and policy

| Command               | Description                                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `scentra environment` | Name this environment on every device (`scentra environment name "Big Box"`, `--reset`), or link peer environments (`link <addr> --pairing-code <code> --access <mode>`, `--from <file>`). |
| `scentra auth`        | Manage pairing codes, sessions, and Scentra Connect device approvals (`pairing create`, `session list/revoke/issue`, `connect-device list/approve/revoke`).                                |
| `scentra theme`       | Manage server-published themes (`set <id>`, `clear`, `show`). See [Appearance](./appearance.md#environment-themes).                                                                        |
| `scentra policy`      | Validate, inspect, and generate MDM/GPO templates for [managed policies](./managed-policy.md) (`check`, `show`, `settings`, `templates`).                                                  |

## Diagnostics and maintenance

| Command                 | Description                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `scentra doctor`        | Inspect database size and reclaim disk space (`--dry-run`, `--fix`); names a settings file it cannot read. |
| `scentra browser setup` | One-time Linux host setup (AppArmor sandbox profile, libraries, fonts) for the headless preview browser.   |
| `scentra browser open`  | Open a URL in the thread's built-in browser or the default browser; Linux terminals use it as `BROWSER`.   |
| `scentra trace summary` | Summarize local server trace latency and errors (`--since 30m`, `--limit 50`).                             |
| `scentra triage`        | Launch Claude Code, Codex, or Antigravity in your terminal with the Scentra triage playbook.               |
| `scentra feedback`      | Send or inspect agent feedback reports (`list [--json]`, `--kind`, `--subject`, `--expected`, `--actual`). |
