# MEHMAAN final local activation

**Verification date** 11 December 2026, Asia/Kolkata

**Readiness** Blocked on the restricted PAL runtime login. The recorded Neon database, CORE login and eight original model artifacts passed read-only verification.

## Repository and local configuration

The official `origin/main` was fetched and matched the starting commit `809ebcf`. Both `a574001` and `b9d79af` are ancestors of the verified checkout. The `upstream` remote remains configured. The activation changes are local to `main`. Use `git log -1 --oneline` to identify the recorded activation revision.

- `.env.local` was rebuilt from the supplied `env`, the prior local configuration, current application settings and the verified restricted CORE credential. The original `env` is intact. The prior `.env.local` was copied and hash-verified under `%LOCALAPPDATA%\MEHMAAN\config-backups\` with the current Windows account as the only explicit grantee. The source `env` and generated `.env.local` also have protected ACLs.
- The Windows profile uses hotel authentication and two configured Worker accounts, enables service orchestration and enables Tavus video for authenticated sessions. Guest links use `http://localhost:3000`. VAANI and MAYA use shadow mode. Automatic synthetic demo scheduling stays off. The learning worker will process eligible queued jobs according to existing governance.
- `PAL_DATABASE_URL` is blank pending the restricted PAL login. The owner URL is retained for read-only migration administration. The launcher overrides `PAL_DATABASE_DIRECT_URL` with an empty value in the website, API and worker environments.
- Next.js loaded all 41 local variables and matched the parsed values. The PowerShell session had no inherited application overrides at inspection. Standard precedence is process environment, mode-specific local file, `.env.local`, then mode and shared dotenv files. The launcher reports differing variable names and supplies a single environment and ephemeral CORE authentication token to its children. Standalone Python entry points consume process variables. Vitest fixtures set their own test configuration.
- `.env.example` documents the local profile. The Git, Docker and Vercel ignore rules protect local secrets and runtime data. The CORE Dockerfile already uses a context allowlist. Hosted templates remain under `docs/brain/cloud`.
- The redacted Git scan found a copy of `env` reachable from local Codex snapshot refs. `env` is absent from the index and ordinary local branches and fetched remote branches inspected during the audit. The scan covered 1,511 reachable blobs and commit objects. Rotate the previously shared Neon owner credentials for both endpoints, reception password and Worker passwords, and the Sarvam, Groq, Tavus and Resend keys. Keep existing artifact trust material while migrating signed artifacts. Review the local snapshots through the owning tooling before deleting or rewriting refs.

| Changed files | Purpose |
| --- | --- |
| `.gitignore`, `.dockerignore`, `.vercelignore`, `.env.example` | Protect local files and document the Windows runtime settings. |
| `tooling/start-core-dev.mjs`, `tooling/database.mjs`, `brain/local_preflight.py`, `brain/learning/worker.py` | Verify dependencies, DB grants, ports and active artifacts. Supervise API, website and worker startup. Check migration history independently of the PAL login. |
| `tooling/verify-core-hotel.mjs`, `tooling/verify-core-postgres.mjs`, `tooling/verify-core-phase3.mjs`, `tooling/verify-live-call.mjs`, `tooling/verify-evaluation.mjs` | Isolate test services from the private profile and exercise the current evaluation UI. |

## Database readiness

| Endpoint | Read-only result |
| --- | --- |
| `ep-withered-tree-bdpgfht4.c-8.us-east-2.aws.neon.tech` and its paired pooler | `neondb` has both initialized PAL state rows, demo state, CORE schemas and four active models per hotel and demo scope. The direct owner and pooled CORE connections authenticated. The restricted CORE login had the expected grants on 20 tables. |
| `ep-little-leaf-bdkipxy0.c-8.us-east-2.aws.neon.tech` and its paired pooler | `neondb` has separate PAL state and demo records. No CORE migration history, CORE model registry or scoped CORE roles were present. |

The existing `db:check -- --direct-only --development-host …` ran in a READ ONLY transaction over verified TLS 1.3. Committed migrations `0001`–`0011` matched their applied checksums, with zero pending migrations. The security-definer functions from `0005`, `0007` and `0010` were owned by `mehmaan_core_append`. CORE had execute access to its memory functions. Forced RLS was enabled on events, outbox, memories and models. `withered-tree` matches the development target in the project history. The Neon Console branch display name was unavailable from the PostgreSQL connection. No remote writes, migration applications or grants were performed.

### Mandatory action

| Missing item | Exact variable or dependency | Why required | Where to obtain it | Action |
| --- | --- | --- | --- | --- |
| Restricted PAL runtime login | `PAL_DATABASE_URL` with `mehmaan_pal_local` | The website needs to read and update initialized PAL state and publish scoped events in the same database as CORE | In Neon, find the development branch whose **direct** endpoint is `ep-withered-tree-bdpgfht4.c-8.us-east-2.aws.neon.tech`. Select `neondb` in the SQL Editor. | Create the login using the SQL below, store its **pooled** connection URL privately in `.env.local`, grant the project permissions, then run the preflight. |

In the Neon SQL Editor, use an authorized administrative login for the identified development branch. Create the restricted role through SQL. Neon Console roles created through the role management form inherit administrative membership. [Neon role management](https://neon.com/docs/manage/roles)

```sql
CREATE ROLE mehmaan_pal_local LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOINHERIT NOBYPASSRLS PASSWORD '<strong private password>';
```

In **Connect**, select the same branch, `neondb`, `mehmaan_pal_local`, and **Connection pooling**. Save the resulting URL in `.env.local` as `PAL_DATABASE_URL` with `sslmode=verify-full`. The host must be `ep-withered-tree-bdpgfht4-pooler.c-8.us-east-2.aws.neon.tech`. Keep `PAL_PREINITIALIZED=1`. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)

```powershell
node tooling/database.mjs grant-pal-runtime --development-host ep-withered-tree-bdpgfht4.c-8.us-east-2.aws.neon.tech --role mehmaan_pal_local
npm.cmd run dev:core -- --check
```

The grant command requires USAGE on `public` and `mehmaan_core`, SELECT and payload UPDATE on `mehmaan_pal_state`, SELECT, INSERT and payload UPDATE on `mehmaan_demo`, and EXECUTE on the four PAL event publisher functions. The preflight checks the login, initialized rows, publisher permissions, migration history and CORE grants.

## Original models

All entries are active version 1. The path for each is `brain/artifacts/<family>/<model id>/v1/artifact.bin`. Each file matched its registry SHA-256, loaded as Joblib and produced a prediction with the versions recorded by training. The joined registry and dataset metadata identified four synthetic artifacts per scope and zero real training samples. The production files use the unsigned local storage format with registry checksum verification.

| Scope | Family | Model ID | SHA-256 | Prediction on fixed synthetic input |
| --- | --- | --- | --- | --- |
| Hotel | Intent | `cdc0da6d-0196-4a32-9011-eea1c25d4430` | `84fc21ba017f63b971881a0cf899adc8e979a88f9e7093c50df30e1a44d75153` | order |
| Hotel | Recommendation | `39c963b5-f439-448f-9863-dc264538a02b` | `981701ca3ecbf43aace12786c35271d7787fe7304f32553fe5e0281ebd175b17` | class 1 |
| Hotel | Demand | `3a716bd9-c063-40e1-b8ab-cd32f169abd8` | `86686ce9e7d4500c81ed00d71ed26608e41aa56c847e1da6aef4f7d41d3c0cb6` | 9.4755 |
| Hotel | Anomaly | `3249c13a-b0f3-4e0d-9b84-fbfa87d527cc` | `c7584f814a678b5ac034c80b51af634d14cee68d8b59bf83839ca53f3575810a` | class 0 |
| Demo | Intent | `3cc2d0d2-8a3b-4f6d-8b9d-401f2a0eda8d` | `78c8aa4f6d13aaf612f4d3130731b82512e9646e858be5e265389773f1435451` | order |
| Demo | Recommendation | `d0cd5a3f-dd6f-4e56-a2d2-8a0ea76bbac4` | `00ebb82f753505823a6d3b5412f21480793e213a34c854704d168498026c7361` | class 1 |
| Demo | Demand | `cb59de5a-9024-452e-b879-d2bcd37a6664` | `a84765fefa503e1c73d51555a0e02f1ca9d6dbfe2c4111454989bb7cb18697b5` | 9.4755 |
| Demo | Anomaly | `6b392f55-5600-4a46-af33-15db1f9dcdd2` | `9beeab5b537d45d901d2c723062428d915f8d85de2ffa78be057ccce8b465aa5` | class 0 |

The active files used scikit-learn 1.7.2, NumPy 2.3.5, SciPy 1.16.3 and Joblib 1.5.2. The existing Python 3.13 environment passed `pip check`. Build and TypeScript tests used Node.js 25.2.1 and the installed lockfile dependencies.

## API, workers and feature verification

| Area | Result | Evidence and limits |
| --- | --- | --- |
| Local stack against Neon | **Blocked** | Launcher reports missing `PAL_DATABASE_URL` and exits before starting services. No SQLite fallback. |
| CORE API against Neon | **Pass, read-only** | Windows loopback Uvicorn reached DB readiness. Unauthenticated summary returned 401, invalid scope 403, and authorized hotel readiness, summary and training lab returned 200. |
| Workers and durable events | **Pass, disposable PostgreSQL** | Experience heartbeat, scoped event ingestion, deduplication, retry and restart persistence exercised. Learning worker processed isolated synthetic jobs and recovered a job lease. |
| Authentication and invitations | **Pass, fixtures** | Reception, Worker and Guest roles, one-use guest invitation, room and stay scoping, QR/email payload, transfer, checkout revocation and clean next stay. Email transport mocked. |
| VAANI | **Pass, fixtures** | Typed and recorded-input regression coverage for ordering, quantities, variants, ambiguity, corrections, confirmation, cancellations, dietary and budget filters, availability, recommendations, guest memory and fallbacks. English, Hindi, Gujarati and Hinglish covered by automated paths. Live microphone and every locale require operator acceptance. |
| MAYA | **Pass, fixtures** | Operational read and update flows, rooms, inventory, maintenance and service handling, stock and future demand, shadow comparisons and Digital Twin evidence. Staff response and command restrictions exercised. |
| Worker Assistant and workforce | **Pass, fixtures** | FNB and Housekeeping permissions, claims, packing, assignment, mocked delivery, completion, reminders, calendars, private checklists, shift visibility and restart persistence. Voice capture was mocked. |
| Service orchestration | **Pass, fixtures** | One billed parent and independent department tasks and notifications, permission checks and delivery progress. |
| Billing and checkout | **Pass, fixtures** | Room bill, payment choice, cash confirmation, persistence and privacy cleanup. Payments used simulated methods. |
| Neural Overview, Training Laboratory, Memory Explorer, Brain Evolution, AI Governance | **Pass, browser and disposable CORE** | Displayed persisted activity, jobs, scoped memory, model versions and rejection evidence. CORE failure, role boundaries and fallback tested. |
| Digital Twin and canonical hotel | **Pass, browser and disposable CORE** | Saved scenario runs, idempotency, scope isolation, MAYA scenario read and three floors with 24 canonical rooms. |
| Learning and governance | **Pass, disposable CORE** | Synthetic dataset lineage and checksum, training and evaluation, candidate rejection, approval, activation and rollback. Existing Neon registry was read-only. |
| Recorded replay and ROS 2 | **Replay passed, Ubuntu pending** | The recorded Room 102 motion, collection pose and dock replay passed on Windows. All 24 room labels were visible and distinct on desktop and mobile. Live Gazebo, Nav2, bridge handoff and robot operation require the existing Ubuntu profile and its separate SQLite store. |

Fresh baseline results were 510 Vitest passes with nine PostgreSQL tests skipped. A separate disposable PostgreSQL run passed all nine of those tests. ESLint, TypeScript, the production build and all 19 Python unit tests passed. The initial parallel runs hit Windows commit-memory pressure. Bounded Node memory, one Vitest worker and one BLAS thread were sufficient on retry. Use the test fixture entry points with disposable data.

The full Hindi browser journey passed with typed text and a mocked robot bridge, including ordering, order collection, maintenance completion, payment and checkout. The public evaluation fixture passed ordering, refresh persistence, robot assignment through MAYA, inventory, maintenance and cash confirmation after its stale locators and replies were updated. Mocked guest and staff video passed in desktop and mobile Chrome. The local preflight rejected an owner URL, an invalid PAL mode and a corrupted copy of an active artifact.

## Provider checks and measured performance

| Provider | Live result | Remaining feature acceptance |
| --- | --- | --- |
| Sarvam | A fixed English phrase produced 29,257 bytes of audio in 683 ms. Transcription returned the expected phrase in 347 ms. Both HTTP responses were 200. | Repeat with real microphones in Guest, Reception and Worker. Check interruption and playback in each required language. |
| Groq | Authenticated model listing returned 200 in 512 ms and included the configured model. | Live completion in an approved assistant session. |
| Tavus guest and staff | Both existing PAL lookups returned 200 and reported Echo mode. | Create a short approved guest and staff session, then confirm close and resource release. |
| Resend | Domain listing was reachable and denied the list operation for the configured restricted key. | Verify the sender domain and perform one approved controlled send. |
| OpenRouter | Optional key is empty. | Add `OPENROUTER_API_KEY` for the separate interpretation endpoint if it is needed. |

Measured against Neon, isolated CORE reached readiness in 4.915 s. Authenticated responses took 1.178 s for readiness, 1.149 s for summary and 2.511 s for the training lab. The first model load was 1.295 s including native library imports. Subsequent loads were 11–21 ms. Across 30 warm samples per model, medians were 0.55–2.30 ms and p95 values were 0.62–2.62 ms. The model verification process used 1.39 s of CPU over 16.65 s of wall time including Neon queries.

On disposable local PostgreSQL, the API and workers reached API readiness in 2.33 s. Idle process working sets were 58.94 MiB for the API, 49.76 MiB for experience collection and 49.77 MiB for learning. Over eight idle seconds they used 0.0312, 0.0156 and 0.0156 CPU seconds respectively. The production build reported 6.8 s of compilation, and the recorded replay fixture returned its first successful HTTP response in 749 ms. Browser turn detection with mocked audio had a median of 705 ms. Complete-stack startup, queue latency under hotel load and extended resource measurements on the Neon-backed hotel remain pending PAL access.

## Local startup and shutdown

From `E:\Mhemaan`, once the mandatory preflight passes:

```powershell
npm.cmd run dev:core
```

Open [MEHMAAN](http://localhost:3000) or the [Neural Command Centre](http://localhost:3000/core). The loopback [CORE readiness endpoint](http://127.0.0.1:8051/readyz) returns the live database readiness status. The launcher checks the port and model files, then waits for API readiness, the experience collector heartbeat, learning worker database connectivity and a successful website response. Press **Ctrl+C** in the launcher terminal to shut down the stack.

After startup, sign into a controlled test stay and verify the invitation uses the localhost origin. Test a pending quote, confirmation, cancellation, simulated payment and checkout, and verify the old guest link loses access. Use approved guest and staff sessions for Tavus, approved speech samples for Sarvam and an approved address for mail acceptance. Set the guest origin to the private HTTPS URL when Tailscale is configured separately.

After reviewing the local commit, the manual publication command is `git push origin main`.

**Final readiness verdict** The local configuration, launcher, eight original models and read-only Neon CORE access are verified. The complete local hotel stack remains blocked by the missing restricted PAL login.
