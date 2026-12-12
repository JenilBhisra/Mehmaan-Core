<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Local startup

- Open the active source checkout. On this Windows workspace it is `E:\Mhemaan`. Check `git rev-parse --show-toplevel`, `git status --short --branch` and `git log -5 --oneline` before restarting. Use the current working tree, including uncommitted edits. Deployment copies and old checkouts can contain different code.
- Run `npm.cmd run dev:all` in PowerShell or `npm run dev:all` on other platforms. Use the installed Node dependencies and the CORE Python environment (`CORE_PYTHON` when configured). This command starts Next.js from source, the loopback CORE API, the experience collector and the learning worker. Wait for its ready messages and use Ctrl+C in the launcher terminal to stop the stack.
- Keep the existing environment and databases. Run `npm.cmd run dev:all -- --check` for the read-only configuration, PostgreSQL and model preflight. Resolve any preflight error against the configured development environment. Worker sign-in requires `PAL_ACCESS_MODE=hotel` and a configured `PAL_WORKER_ACCOUNTS`. The web-only `npm run dev` is for frontend work and demo profiles. `npm start` serves a production build.
- For a listener conflict, identify the process on port 3000 or 8051 before stopping anything. On Windows use `netstat -ano` and inspect the owning PID and its parent command line. Stop an outdated Mehmaan process from its launcher terminal when possible. Verify the listeners before retrying. If development output is stale, stop the launcher and run `npm.cmd run dev:all -- --fresh`. This archives only `.next/dev` under the ignored `.mehmaan/next-dev-archive/` directory and recompiles it from source.
- Verify the landing page at http://127.0.0.1:3000/, role sign-in at http://127.0.0.1:3000/login, the authenticated Command Centre at http://127.0.0.1:3000/core, and the CORE readiness endpoint at http://127.0.0.1:8051/readyz. From the sign-in screen select **Worker sign-in** and use a configured Worker account to open the dashboard. Use a Reception session to verify CORE pages.
- Live ROS 2 simulation uses the separate Ubuntu profile in `ROS2 Simulation/README.md`.
- In development hotel mode, claimed and prepared deliveries can run in the software fleet while ROS 2 is off. The Worker confirms loading in **Prepare & Load** and the guest confirms collection in **My Fleet**. Set `MEHMAAN_SIMULATED_DELIVERIES=0` to disable this local simulation.
