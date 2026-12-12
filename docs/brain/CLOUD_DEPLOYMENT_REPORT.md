# MEHMAAN CORE cloud deployment

The release is prepared from `a574001` on the official `JenilBhisra/Mehmaan-Core` repository. Northflank runs the Python API, experience collector and learning worker. Vercel retains PAL, the guest and staff interfaces, the session checks and the existing provider integrations. Neon retains PAL state, CORE queues, the registry, evaluations and governance history. The ROS 2 launcher remains a separate on-host SQLite profile.

Keep Vercel CORE disabled through the deployment checks below. Production acceptance still requires the intended Neon branch, matching scoped registry and private artifact store, and a Linux resource run at the requested limits.

## Deployment audit

| Finding | Release treatment |
| --- | --- |
| CORE was loopback-only, with a Vercel production guard and a development-only Neon endpoint check. | Explicit hosted opt-in validates the Northflank HTTPS origin, shared bearer token and exact Neon pooler. The proxy rejects upstream redirects. Reception, stay and subject authorization continue through the existing PAL routes. |
| The Python intent model calls PAL’s Node parser for its baseline and evaluation. | The image includes Node 22, the pinned TypeScript and Zod dependencies, the same parser and canonical hotel and menu inputs. |
| PAL observations run in the same PostgreSQL transaction as hotel actions. | Hosted telemetry uses a savepoint. A failed observation can roll back independently. Checkout still requires the installed closed-stay guard and durable cleanup record. Ordinary voice and order flows use their existing fallback when the remote CORE API is unavailable. |
| Models and synthetic training snapshots were read from local disk or a protected mount. | Registry checksums and HMAC envelopes preserve immutable versions. A private S3 bucket can provide shared storage across both instances and across redeployments. The existing signed shared mount remains supported. |
| Workforce schedules and service orchestration arrived in `b9d79af`; the merge at `a574001` retained the CORE update. | The Next.js workforce routes, role restrictions, staffing calendar, service dispatch and ROS controller continue to use PAL. Workforce deadline sweeps use request-time PAL processing and a local Node timer. Vercel function lifetimes do not provide a continuous idle scheduler. Verify unattended reminder timing separately if operations depend on it. [Vercel Functions](https://vercel.com/docs/functions) |
| The teammate training pipeline deliberately gates feedback, training and model activation. | The learning service runs the original worker, including hotel outcome collection, synthetic demo automation when explicitly configured, lease recovery, approval and rollback. Hotel recommendations retain the existing compatibility and consent rules. The Vercel defaults leave VAANI in shadow and MAYA shadow comparison off until explicitly selected. |

## Northflank configuration

| Field | API and experience collector | Learning worker |
| --- | --- | --- |
| Service ID | `mehmaan-core` | `mehmaan-core-learning` |
| Service type | Combined Git build and deployment | Deployment using the `mehmaan-core` build |
| Region | `us-central` | Same project and region |
| Repository and branch | `JenilBhisra/Mehmaan-Core`, `main` | Same pinned image SHA |
| Build context and Dockerfile | `.`, `Dockerfile.core` | Same image |
| Compute and instances | `nf-compute-20`, 512 MB, 0.2 vCPU, 1 | Same plan, 1 |
| Startup command | Image default `python -m brain.cloud api-experience` | Override with `python -m brain.cloud learning` |
| Networking | Public HTTP container port `8051`, with provider TLS ingress | No ports |
| HTTP probes | Startup and liveness `/healthz`, readiness `/readyz`, port `8051` | Process supervision |
| Suggested probe timing | Startup every 5 s, 12 failures, timeout 2 s. Liveness every 30 s, 3 failures, timeout 2 s. Readiness every 15 s, timeout 8 s. | Launch logs and queue progress constitute the readiness check. |
| Runtime secrets | Restricted Neon runtime role, API token, artifact HMAC key and read-only artifact identity | Restricted Neon runtime role, artifact HMAC key, dedicated artifact writer identity and a separate service token value |
| Automatic CI/CD | Disable automatic deployment until acceptance | Deploy the same tested SHA manually |

`/healthz` and `/readyz` return only a boolean. `/readyz` checks the scoped database connection and schema access. `/health`, `/ready` and other application routes require a bearer token and a valid CORE scope. Confirm artifact accessibility separately with the transfer CLI and real inference. The app has one Uvicorn worker and an in-flight request limit. The container runs as UID `10001`, sends SIGTERM to both children, allows Uvicorn to drain requests and exits if either child stops. Learning runs singly and keeps the durable database lease and retries. During learning upgrades, suspend the old worker and wait for its instance to exit before starting the new build. The same stop-before-start procedure avoids overlapping experience collection if a rollout would start two collectors. [Northflank region and plan](https://northflank.com/cloud/northflank/regions/us-central), [health checks](https://northflank.com/docs/v1/application/observe/configure-health-checks), [combined rollout behavior](https://northflank.com/docs/v1/application/getting-started/build-and-deploy-your-code)

Northflank documents two Sandbox services, two jobs and one database within its free resource allowance, and one concurrent run per free job. The two-service layout fits the published service count. Confirm compute and billing in the actual project before creation. Northflank supports Multi Read/Write service volumes, but public pricing lists persistent disk separately and supplies no verified free multi-service volume entitlement for this project. Start from an existing private S3-compatible bucket that supports conditional create and budget its storage and egress independently. A shared volume works if the account provides it and both instances can read the same mount. [Northflank pricing](https://northflank.com/pricing), [compute and quotas](https://northflank.com/docs/v1/application/billing/resource-plans-and-quotas), [persistent volumes](https://northflank.com/docs/v1/application/databases-and-persistence/add-a-volume)

The API and collector are the first co-location candidate. If their combined acceptance run exceeds the plan, keep the API on `mehmaan-core` with command `python -m brain.cloud api` and qualify `python -m brain.cloud workers` as the startup command on the private service. If that also exceeds the allowance, running all three continuously is a plan blocker. The experience collector is required for timely cleanup and learning signals. Long-running worker commands use a service. A scheduled job would require a bounded one-shot execution mode and timing verification before it could replace a service.

## Neon and environment setup

- [Northflank runtime template](cloud/northflank.env.example) lists mandatory hosted, database, bearer and artifact values. Storage credentials are runtime secrets. Use the API token on the API service and Vercel. Use the same artifact trust key for all trusted artifact consumers. Only the learning service and the operator importing a bundle use writer credentials. The mounted-storage and S3 modes are mutually exclusive.
- [Vercel runtime template](cloud/vercel.env.example) contains server-side integration values. Keep existing PAL access mode, reception and worker credentials, session settings, origin, email and speech providers in the Web project. Add the variables in Preview or a staging project first, pointed at staging Neon and Northflank. Assign Production separately after acceptance. Never use `NEXT_PUBLIC_` for any CORE variable. [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [Migration template](cloud/migration.env.example) is for a private operator shell. Confirm the direct endpoint, branch, database and owner in the Neon Console. A verified pooled runtime URL uses that endpoint’s `-pooler` hostname with full TLS verification. CORE uses `mehmaan_core_runtime`; PAL uses the dedicated `mehmaan_pal_*` login with preinitialized tables. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling), [Neon roles](https://neon.com/docs/manage/roles)
- [Artifact transfer template](cloud/artifact-transfer.env.example) separates local source values from destination storage settings. `AWS_SESSION_TOKEN` is required only for temporary AWS credentials. Use a distinct bucket prefix for each environment. Avoid credential files inside the repository and use a protected environment or secret manager.

From a private operator shell, run the read-only migration preflight. An operator with separate approval for a specific endpoint may run it with `--apply`. The command reuses the committed checksummed SQL, including the ownership and privilege compatibility logic for `0005`, `0007` and `0010`. It checks current CORE grants, PAL publisher ownership and the absence of sensitive data access through PAL.

```powershell
$directNeonHost = Read-Host 'Verified direct Neon hostname'
$neonDatabase = Read-Host 'Verified Neon database name'
node tooling/cloud-db.mjs --host $directNeonHost --database $neonDatabase
# After explicit approval for this exact target, only if migrations are pending
node tooling/cloud-db.mjs --host $directNeonHost --database $neonDatabase --apply
```

## Preserve and transfer the trained artifacts

The core artifact directory contains two `v1` files per family. A read-only lookup on the verified development Neon branch matched all eight IDs, versions and SHA-256 hashes against active scoped registry rows. The files total about 1.7 MiB compressed. Local inference loaded them with the registered scikit-learn `1.7.2`, NumPy `2.3.5`, SciPy `1.16.3`, Joblib `1.5.2` and schema `1`. Production registry verification remains part of the rollout.

| Task | Model ID | Active in development scope | SHA-256 |
| --- | --- | --- | --- |
| Anomaly | `3249c13a-b0f3-4e0d-9b84-fbfa87d527cc` | Hotel | `c7584f814a678b5ac034c80b51af634d14cee68d8b59bf83839ca53f3575810a` |
| Anomaly | `6b392f55-5600-4a46-af33-15db1f9dcdd2` | Demo | `9beeab5b537d45d901d2c723062428d915f8d85de2ffa78be057ccce8b465aa5` |
| Demand | `3a716bd9-c063-40e1-b8ab-cd32f169abd8` | Hotel | `86686ce9e7d4500c81ed00d71ed26608e41aa56c847e1da6aef4f7d41d3c0cb6` |
| Demand | `cb59de5a-9024-452e-b879-d2bcd37a6664` | Demo | `a84765fefa503e1c73d51555a0e02f1ca9d6dbfe2c4111454989bb7cb18697b5` |
| Intent | `3cc2d0d2-8a3b-4f6d-8b9d-401f2a0eda8d` | Demo | `78c8aa4f6d13aaf612f4d3130731b82512e9646e858be5e265389773f1435451` |
| Intent | `cdc0da6d-0196-4a32-9011-eea1c25d4430` | Hotel | `84fc21ba017f63b971881a0cf899adc8e979a88f9e7093c50df30e1a44d75153` |
| Recommendation | `39c963b5-f439-448f-9863-dc264538a02b` | Hotel | `981701ca3ecbf43aace12786c35271d7787fe7304f32553fe5e0281ebd175b17` |
| Recommendation | `d0cd5a3f-dd6f-4e56-a2d2-8a0ea76bbac4` | Demo | `00ebb82f753505823a6d3b5412f21480793e213a34c854704d168498026c7361` |

Older integration evidence under `.mehmaan` belongs to disposable test databases. Use the matching registry to determine which files belong to the approved deployment lineage. For a different Neon branch, verify that its registry already contains the same model/version/checksum and governance records. If it does not, arrange a separately approved, scoped database move or use the existing matching branch. Copying a byte bundle neither creates registry entries nor activates models.

On S3, use block-public-access, bucket encryption, versioning and HTTPS. Scope IAM to the environment’s prefix. The API can `GetObject`. The learning worker and import operator can `GetObject` and conditional `PutObject`. Restrict deletion and overwrites, and enforce the `If-None-Match` precondition on writes. Rotate deployment credentials through secret stores. For signed source artifacts, retain the same HMAC key and envelopes. For unsigned files on the original trusted host, the export signs only bytes with the checksum already in the scoped registry. Do not copy guest data into the bundle. The explicit `--include-synthetic-datasets` option selects only original synthetic generator snapshots; feedback-derived snapshots require separate privacy review. [Amazon S3 conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html)

```powershell
# Source shell with the protected source settings and private directory outside Git
$privateBundle = Read-Host 'Private bundle directory'
python -m brain.artifact_transfer registry
python -m brain.artifact_transfer inventory --require-active
python -m brain.artifact_transfer export --bundle $privateBundle --require-active

# Target operator shell with destination storage, target runtime DB and scoped writer identity
python -m brain.artifact_transfer import --bundle $privateBundle --require-active
# Repeat with the read-only API identity after import and again after restart
python -m brain.artifact_transfer verify --require-active
python -m brain.artifact_benchmark --repeats 30
```

The examples use the `hotel hotel` scope. For an authorized demo deployment, pass `--scope demo <registered-scope-id>` consistently to every invocation. Registry checks and transfer enumeration are read-only in PostgreSQL. The tool prints checksums, dependency metadata and registry status. Keep its private operator output outside Git.

## Resource measurements and acceptance

Two Windows runs signed, exported, imported twice, verified and ran 30 synthetic predictions on each of the eight real local files. Tampering was rejected. First verified loads took 1.20–1.48 s including native-library imports. The other loads took 16.50–35.44 ms. Warm medians were 0.62–3.61 ms, and p95 was 0.74–32.12 ms across both runs. The memory-profiled run peaked at 165.06 MiB and used 1.75 seconds of process CPU in 2.58 seconds wall clock. These measurements exclude the API gateway, Neon round trips and object-store latency.

A separate Windows smoke test ran all three processes against disposable PostgreSQL. The API became DB-ready in 2.16 seconds, accepted the fixture token and scope, and rejected unauthenticated or invalid-scope requests. The idle API, experience collector and learning worker used 58.84, 49.75 and 49.83 MiB of process RSS respectively. Over eight idle seconds the API used 0.0312 CPU seconds and both workers were below Windows' CPU timer resolution. This local run used Python 3.13 and the loopback configuration. Linux 3.12, S3 latency, supervised shutdown and enforced limits remain separate acceptance checks.

The image limits BLAS and OpenMP threads to one. Imports defer the heavy ML stack until fitting, evaluation or model use. Inference against immutable S3 artifacts caches at most two deserialized versions in each API process; approvals, activation and rollback verify storage directly. Hosted pools open on demand with two connections per process, and idle workers poll every three seconds. The learning process runs one job at a time and preserves the existing training lease, cancellation and retry behavior. Maximum-size training and Node intent evaluation at `0.2` vCPU remain a resource gate.

Docker and WSL were unavailable on the Windows workstation. The following runs must pass on Docker or staging before treating the 512 MB plan as compatible. Use an isolated migrated Neon branch and a separate artifact prefix for this test. Exercise one representative cold prediction per family, concurrent reads plus checkout cleanup, and the largest accepted training configuration including intent, while monitoring memory and CPU. Log p50/p95, worker lag, lease retries, throttle time and peak RSS. Retest model resolution after restarting each container.

```powershell
docker build -f Dockerfile.core -t mehmaan-core:acceptance .
docker run -d --name core-api-check --cpus 0.2 --memory 512m --memory-swap 512m --stop-timeout 30 --env-file $apiRuntimeFile -p 127.0.0.1:8051:8051 mehmaan-core:acceptance
docker run -d --name core-learning-check --cpus 0.2 --memory 512m --memory-swap 512m --stop-timeout 30 --no-healthcheck --env-file $learningRuntimeFile mehmaan-core:acceptance python -m brain.cloud learning
docker stats core-api-check core-learning-check
docker inspect --format '{{.State.OOMKilled}} {{.State.Restarting}}' core-api-check core-learning-check
docker exec core-api-check python -m brain.artifact_transfer verify --require-active
```

Only run the containerized benchmark in a staging window. Executing it inside the API container shares its resource limit with the live API process and experience collector. To measure actual endpoint latency, hit the authenticated gateway during the load and use its response timings. Docker health verifies the API container; the no-port learning service is monitored by process state and advancing job leases and outcomes.

## Manual release

1. Review the deployment commit and the acceptance results. Keep Vercel CORE flags false during the first release. The commands below are operator steps after approval.
2. Create the two Northflank services with the table values, secret groups and an isolated initial target. Keep build arguments free of secrets. Then manually build and deploy the reviewed revision using the service controls or the API commands below. [Build endpoint](https://northflank.com/docs/v1/api/project/services/start-service-build), [deployment endpoint](https://northflank.com/docs/v1/api/project/services/update-service-deployment)
3. Run the migration and artifact checks on the intended target. Confirm `/healthz` and `/readyz` return 200, `/summary` returns 401 without the token, a bad scope returns 403, and valid hotel-scope credentials can reach `/ready`. Confirm both worker processes are active, then verify the Vercel Preview with a test Reception and test guest stay.
4. In the Vercel project backing `https://mehmaan-seven.vercel.app`, enter the verified **Production** runtime variables, set both CORE flags to `true` and create a fresh production deployment. Keep provider keys, secrets and service auth server-side. If reverting, set both flags false, redeploy and keep the experience collector running for outstanding checkout cleanup. [Vercel CLI deployment](https://vercel.com/docs/cli/deploy)

```powershell
git fetch origin
git merge-base --is-ancestor origin/main main
if ($LASTEXITCODE -ne 0) { throw 'Review and integrate upstream changes before publishing' }
git push origin main

$commit = (git rev-parse main).Trim()
$nfProject = Read-Host 'Northflank project ID'
$nfServices = "https://api.northflank.com/v1/projects/$nfProject/services"
$nfHeaders = @{ Authorization = "Bearer $env:NORTHFLANK_API_TOKEN" }
$coreBuild = Invoke-RestMethod "$nfServices/mehmaan-core/build" -Method Post -Headers $nfHeaders -ContentType 'application/json' -Body (@{ sha = $commit } | ConvertTo-Json -Compress)
# Wait for the build to succeed. Deploy that build ID to the combined API service from Builds.
$coreBuild.data.id
# Suspend an already-running learning worker and confirm its old instance exited before this update.
$learningDeployment = @{ internal = @{ id = 'mehmaan-core'; branch = 'main'; buildSHA = $commit; buildId = $coreBuild.data.id }; docker = @{ configType = 'customCommand'; customCommand = 'python -m brain.cloud learning' } }
Invoke-RestMethod "$nfServices/mehmaan-core-learning/deployment" -Method Post -Headers $nfHeaders -ContentType 'application/json' -Body ($learningDeployment | ConvertTo-Json -Compress -Depth 4)
# Resume the learning service in the dashboard if it was suspended for this update.

# Run from a clean checkout linked to the existing Vercel project after setting Production variables.
vercel deploy --prod
```

## Regression and repository evidence

| Check | Result |
| --- | --- |
| TypeScript, ESLint and Next.js production build | `npm run typecheck`, `npm run lint` and `npm run build` passed. |
| Vitest | 510 passed, 9 skipped. Includes service orchestration, workforce and PAL fixture coverage. |
| Python unittest | 19 passed on Python 3.13. |
| Existing Hindi guest and staff browser journey | Passed VAANI and MAYA typed multilingual commands, Worker Assistant packing and housekeeping, room billing, service-ticket resolution, guest invitations, checkout and mocked ROS delivery. |
| Disposable PostgreSQL and browser CORE suite | Applied and checksum-verified migrations `0001`–`0011` locally and checked runtime grants for 20 tables. The full phase-5/final-dashboard fixture passed all six tabs, Digital Twin, scoped memory, consent, cleanup with CORE disabled, outages, learning, governance and restricted PAL checkout. A separate verifier passed session persistence and isolation across two Next.js processes. |
| Artifact transfer | Real local files passed the signed filesystem round trip, repeat import and tamper rejection. The pinned S3 SDK passed conditional create, retry/idempotence, conflicting-object and access-error tests with a stubbed service. |
| Secret audit | Scanned 1,242 reachable blobs and commit bodies from fetched official and upstream references with credential-format and known-local-value checks. Zero matches. This was a redacted pattern scan. |
| Pending external tests | Python 3.12 Linux image, resource enforcement, real S3 permissions and persistence, hosted HTTPS and Neon production preflight, live speech providers and Ubuntu ROS 2. |

## Production readiness checklist

- [ ] Confirm the target Neon project, branch, database and role grants. Compare checksummed migrations `0001` through `0011`.
- [ ] Confirm active versions in the intended registry and import and verify private artifacts for those exact rows. Confirm inference after redeploying.
- [ ] Pass the constrained API plus collector and learning-worker tests. Confirm both queues progress, training cancellation and retry work, and memory survives checkout and restart only as permitted by consent and cleanup policy.
- [ ] Verify the Preview as Reception, Worker and Guest. Cover managed staff permissions, multilingual voice, service dispatch, ordering, billing, rooms, housekeeping, consent and checkout, all six Command Centre tabs and Digital Twin. Run microphone and live provider checks using approved accounts. Confirm the separate Ubuntu ROS 2 profile on its target host if required.
- [ ] Verify PAL ordering and billing during CORE downtime. Confirm no unauthenticated sensitive API responses. Enable Vercel Production only after successful preview testing.
