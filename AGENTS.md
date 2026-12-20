# Scentra Code: notes for coding agents

Scentra Code is a desktop app (Electron) that runs coding agents and gives them one interface.

- **you** = the agent reading this file. **user** = the person driving coding agents in Scentra Code. **agent** = a coding agent running inside Scentra Code.
- Toolchain: Vite+ (`vp`). Install with `vp i`. Typecheck with `vp run -r typecheck`. Run a package's tests with `vp test run` inside it.
- Keep changes small and focused. Do not commit plans, research notes or scratch files.

## Where code lives

- `apps/server` - WebSocket, event-sourced orchestration (`Orchestrator` → `EventSink` → `EffectWorker`), providers, checkpointing. Read [02_effect-services.md](docs/internals/02_effect-services.md).
- `apps/web` - React/Vite UI. `apps/desktop` wraps it in Electron. `site/` is the static download page.
- `packages/contracts` - Effect/Schema wire contracts plus small derived helpers. No heavy runtime logic.
- `packages/shared` - shared runtime utils, subpath exports, no barrel.
- `packages/client-runtime` - client connection and domain state shared by the clients.

### Internal docs by area

Read the matching doc before changing code in that area; code review enforces them.

| Area                                       | Read first                                                                                               |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Architecture & orchestration               | [00_glossary.md](docs/internals/00_glossary.md), [01_architecture.md](docs/internals/01_architecture.md) |
| Server Effect services & errors            | [02_effect-services.md](docs/internals/02_effect-services.md)                                            |
| Providers & ACP                            | [03_providers.md](docs/internals/03_providers.md)                                                        |
| Auth, MCP, guest links, assets, security   | [04_environment-auth.md](docs/internals/04_environment-auth.md), [SECURITY.md](SECURITY.md)              |
| Remote routes, peer links, previews        | [05_remote.md](docs/internals/05_remote.md)                                                              |
| Scentra Connect & relay                    | [06_scentra-connect.md](docs/internals/06_scentra-connect.md)                                            |
| Server updates & crash recovery            | [07_server-updates.md](docs/internals/07_server-updates.md)                                              |
| Telemetry & analytics                      | [08_product-analytics.md](docs/internals/08_product-analytics.md)                                        |
| Client connection & sync runtime           | [09_connection-runtime.md](docs/internals/09_connection-runtime.md)                                      |
| Web UI primitives, styles & React Compiler | [10_web-ui.md](docs/internals/10_web-ui.md)                                                              |
| Translations & UI copy                     | [14_i18n.md](docs/internals/14_i18n.md)                                                                  |
| Writing & reviewing tests                  | [15_testing.md](docs/internals/15_testing.md)                                                            |
| Wire budgets, server metrics & perf        | [16_performance-regressions.md](docs/internals/16_performance-regressions.md)                            |
| Repo & package scripts                     | [17_scripts.md](docs/internals/17_scripts.md)                                                            |

## Taste

- Complexity belongs at the adapter boundary. Orchestration stays pure, UI stays dumb.
- Client mutations use `createEnvironmentRpcCommand`, declare protected methods in `CLIENT_GUARDED_RPC_SCOPES`, and gate UI with `permissionAtom` (server stays authoritative). Keep raw RPC clients inside `rpc/`.
- Server features are Effect services using `Effect.fn("Service.operation")` with thin transport handlers; see [02_effect-services.md](docs/internals/02_effect-services.md).
- `apps/web/src/components/ui` exports own their look (`shadcn/no-restyle` enforces this); see [10_web-ui.md](docs/internals/10_web-ui.md).
- Inferred types over annotations. `any` is the enemy.
- Default to no comment. Write one only for a constraint, external quirk, or invariant the code can't show (1–4 lines max; `scentracode/no-low-value-comments` enforces this).
- React effects are only for synchronizing with external systems. Derive in render and act in handlers; any remaining effect states its reason via `// oxlint-disable-next-line scentracode/no-unreasoned-state-sync -- <why>`.
- No continuously repainting animations; they peg the GPU on high-refresh displays.
- Security matters, but do not over-index on dev-mode or maintainer-only features. Read [SECURITY.md](SECURITY.md) before auditing or triaging reports.
- If a rule here fights the task in front of you, say so loudly and get a human sign-off before breaking it.
