# MEHMAAN judge presentation guide

## Start here

MEHMAAN connects a guest, Reception, and the hotel team. VAANI takes guest requests. MAYA helps Reception read hotel state and prepare actions. Worker Assistant helps staff act on waiting work. PAL records the accepted hotel action. CORE collects evidence, evaluates models, supports recommendations and lets Reception compare plans before making changes.

Open `E:\Mhemaan` in PowerShell. Run `npm.cmd run judge:serve -- --built`. Then run `npm.cmd run judge:prepare` in a second terminal and wait for the evidence summary. Use [the judge sign-in page](http://127.0.0.1:3056/login). Select **Reception sign-in** and use the generated password in the ignored `.mehmaan/judge/profile.json`. Worker username is `rehearsal`; the same file contains its separate password. Keep that file off screen. Open [Command Centre](http://127.0.0.1:3056/core).

Every guest, stay and historical allocation in the staged hotel is synthetic. A confirmation still runs actual code and commits application records. Show a source, ID or model version whenever you explain a number.

## Neural Overview

**What it does and why.** It shows the operational evidence that reached the intelligence system. Reception can tell whether a guest or staff action was recorded, whether the collector processed it, and whether each assistant has recent activity.

**Show it.** Open [Neural Overview](http://127.0.0.1:3056/core). Read **Recorded events**, **Validated experiences**, **Pending experiences**, **Active models** and **Operational memories**. Open **Data source monitor** and **Overview metric provenance**. Set **Activity window** to **All recorded activity** to show the prepared chart, then change to **Past 60 minutes** when demonstrating a new action. Use the topology or a subsystem button to focus **Live activity**. Open an event to see its correlation ID. Scroll to **Experience composition**, **Outbox**, **VAANI memory and feedback**, **Assistant activity**, **Voice evaluation** and **Validated experience evidence**.

**Try it.** From Reception, open MAYA through the **Assistant** control and switch to typing with **Type instead**. Send `What is hotel occupancy?`. Return to Overview. MAYA's **Transcript turns** and **Replies generated** can increment. A read-only answer does not need a hotel mutation. For a committed action, sign in as a guest and send `Bring two 500 ml water bottles`, then choose **Confirm** on the preview.

**Say this.** “This screen shows what travelled from the assistants into CORE. A question produces a turn and a reply. A confirmed order also changes PAL and creates linked order and stock evidence. I can use one correlation ID to follow those records, and the outbox tells me whether the collector has processed them.”

**If asked.** PostgreSQL stores redacted events and applies scope on queries. Case labels for experiences come from the collector or a reviewed workflow. The outbox is a delivery queue. Pending experiences can still exist when that queue is empty. Operational memory counts a specific operational type and stay memory has its own lifecycle. Phase 6.2 scores are an earlier synthetic transcript evaluation. If the 60-minute chart is quiet, change the window or send a fresh message. If the network drops, use the source monitor for the last health check and collector heartbeat.

## Training Laboratory

**What it does and why.** It creates controlled hotel examples and records the full path from a dataset to a fitted model. A judge can inspect what the model studied and verify that the test examples were held out.

**Show it.** Open [Training Laboratory](http://127.0.0.1:3056/core/training). Expand **Judge rehearsal** for prep progress, saved counts, and the verified PAL correlation. Under **Datasets and splits**, choose a saved **Dataset** and inspect train, validation and test. Under **Job activity**, point to both fitted runs and the follow-up validation. Open **Evaluation and approval** and choose a **Model version**. Demonstrate fast inference in **Inference sandbox** by choosing **Model family**, using the **Version 1 features** JSON below and clicking **Run prediction**.

| Model family | Version 1 features to paste |
|---|---|
| Multilingual intent recognition | `{"text":"Please bring two water bottles"}` |
| Guest recommendation | `{"hour":8,"item":"chai","persona":"business","price":25,"stock":15,"preferred":true,"recent_orders":2}` |
| Inventory demand | `{"item":"water-bottle","weekday":5,"occupancy":0.82,"scenario":"normal","recent_mean":18,"last_week":20}` |
| Operational anomaly | `{"units":16,"wastage":8,"delay":19,"count_gap":3,"staff":3,"robot":true}` |

**If a judge asks to train.** Under **Simulation configuration**, keep canonical mode, choose **Smoke**, use 90 days, occupancy 0.72, 1.6 orders, seed 42 and equal language weights. Click **Generate dataset**. Choose the completed dataset, select model families and click **Train selected models**. **Job activity** shows stages and permits an active job to be cancelled. **Evaluate candidate** queues a validation evaluation. Use prepared evidence during a timed presentation. **Open saved comparisons or run a new scenario** goes to the scenario laboratory inside Digital Twin.

**Say this.** “We generate example operations we can reproduce with a seed. The model studies the training examples, validation helps check it, and a separate test group measures it. I can run an inference now and show which artifact and feature schema answered. Training creates a candidate and a human approval is required for activation.”

**If asked.** The smoke dataset has 12,732 synthetic samples across the four tasks. Its manifest, job IDs and SHA-256 checksums link datasets and artifacts. A visible job with no progress calls for checking that the learning worker is running. When an artifact is unavailable, open its registry evidence and use another verified family.

## Memory Explorer

**What it does and why.** It shows how a guest can give permission to remember a preference for the stay. It also provides a shared synthetic teaching area for practicing corrections without reading active guest memories.

**Show it.** Open [Memory Explorer](http://127.0.0.1:3056/core/memory). Point to **Stay memory lifecycle**, including consent counts and completed cleanup. Use **Search memories** for `coffee` or choose a **Type**. Select the correction in the graph or evidence list, then open **Evidence inspector** for source, expiry, related event and observed evidence. Expand **Teach the Brain**. Enter `Bring one coffee`, set **Language** to English, and click **Inspect interpretation**. Choose Coffee and quantity 2 under **Canonical item** and **Quantity**, click **Validate correction**, then repeat the original request. Show the retrieved correction. To demonstrate a preference use **Sandbox preferred item** and **Save sandbox preference**.

**Guest proof.** In Reception **Rooms**, issue a guest invite for an occupied test room. Open the sign-in link in a separate browser context. In the guest memory controls, enable personalization and set an item preference, then ask for a suggestion in VAANI. Inspect the stay's memory in the guest view. Checkout ends that stay's access and the cleanup count moves from requested to completed when the collector processes it.

**Say this.** “Here I can teach a correction and replay the same request. The record shows what was learned and when it expires. Real guest permissions would be tied to the current stay. Reception only sees aggregate stay counts, while the teaching records here are synthetic and safe to display.”

**If asked.** Consent has a scope and date. A review is tied to the session and stays cannot read one another's records. A validated interpretation correction is separate from training eligibility. The WebGL fallback list opens the same evidence objects. If a preview expired, start another preview. If the prepared graph is quiet, the list and new teaching controls still work.

## Brain Evolution

**What it does and why.** It shows the version and evidence behind each model. A hotel team can see what is active today, where it came from, and whether a newer candidate has an independent evaluation.

**Show it.** Open [Brain Evolution](http://127.0.0.1:3056/core/evolution), expand results for recommendation v1 and v2 and select a version in **Model lineage**. Compare the dataset ID, model version, baseline, candidate score, training run, artifact checksum, and evaluation history. Use **Versions created on or after** if you want to filter by date. For a rollback use **AI Governance → Model decisions → Roll back** on an active version with a recorded predecessor.

**Say this.** “A version number tells us which training run produced the artifact. The score belongs to its test set. This newer recommendation candidate used a different data seed, so I can show its results without calling it better than the current model. Governance records who approves, rejects, activates, or rolls back an eligible model.”

**If asked.** A rollback is offered when the active model has an eligible retired predecessor. A rejected candidate or an artifact with a mismatched checksum has no path to silent activation. Some old registries contain model records without the current training-job rows. A missing job history reflects missing scoped job evidence.

## Digital Twin and Predictive Operations

**What they do and why.** The Twin lets Reception compare how the same hotel workload behaves under different rules. Predictive Operations observes the current hotel, helps stock planning, and points out where floor staff are under pressure.

**Show a saved run.** Open [Digital Twin](http://127.0.0.1:3056/core/digital-twin). In **Saved runs**, choose **Inventory shortage**. Point to baseline and assisted outcomes, then switch **Timeline policy** and move the **Room event** slider. Expand **Room status list** or inspect a room in the hotel map. Run a fresh comparison with **Scenario → Robots unavailable → Run comparison**. Eight prepared runs cover normal, high occupancy, festival, shortage, reduced staff, simultaneous orders, checkout rush and unavailable robots.

**Show operational prediction.** Select **Open Predictive Operations**. Under **Predictive inventory → Item**, choose **Water bottle 1 L** to show the shortage and restock recommendation. The stored snapshot had 6 usable units, 8 estimated allocations and 7 suggested additional units including reserve. Choose **Water bottle** or **Chai** for **Compare the demand model in shadow mode**. Enter **Estimated occupied rooms today** 18, choose **normal** under **Documented operating conditions**, then click **Compare model**. Point to the version, timestamp and prediction record. Scroll to **Operational alerts**, **Floor workload**, **Housekeeping queue**, **Model availability**, **Recent shadow predictions** and **Room readiness map**. A Worker claim or completed service can move a workload count.

**Say this.** “In the shortage replay both policies face the same 72 incoming tasks. The baseline completed 51 and the assisted policy completed 68. Those figures come from an operational replay. The next screen shows actual PAL records in the rehearsal, including what was allocated and what is still in stock. A forecast is advice, and PAL still controls orders and inventory.”

**If asked.** The next-day baseline averages at least three usable uncensored allocation days. A shadow comparison requires seven good days and supported features. An allocation is a stock commitment, and does not measure every attempted request. Digital Twin dispatch uses simulated service and travel assumptions. The separate ROS 2 system would supply measured robot data in a different profile.

## AI Governance

**What it does and why.** It checks whether feedback can be reused, shows which models were approved, and reports what monitoring can measure. Staff can see where evidence is missing before relying on a score.

**Show it.** Open [AI Governance](http://127.0.0.1:3056/core/governance). In **Learning eligibility**, expand **Evidence and eligibility policy**. Show why hotel corrections appear in experience counts without qualifying for model fitting. Under **Operational monitoring**, show shadow latency, linked outcomes and prediction mix coverage. Expand **Synthetic historical backtest** and compare 4.05 units model MAE with 2.75 units for the mean on 21 SKU-days. Open **Model decisions** to show artifact verification and **Governance audit** to show recorded activation. Point to **Failed memory cleanup** and **Training failures** as operational recovery views.

**Say this.** “The model predicted real values using synthetic hotel observations. Here it performed worse than the simple mean on our rehearsal replay, and we show that exactly. Live shadow accuracy needs later reconciled observations. We also record which model decisions were made and only allow eligible training examples to be reused.”

**If asked.** The scheduler requires an eligible synthetic demo scope and at least six accepted and six rejected examples plus other checks. A production forecast outcome links a genuine prior prediction to a later inventory reconciliation. Drift needs 30 predictions in both 15-day windows. When an operator sees insufficient evidence, they can inspect the source and dates instead of interpreting a missing score as a zero.

## Four trained model families

| Family | How it learns | Website role, example and limit |
|---|---|---|
| Intent | Character TF-IDF converts fragments of multilingual requests into numerical features. Logistic regression classifies the full request. Synthetic grouped utterances include English, Hindi, Gujarati and Hinglish. Test macro F1 was 0.848 against a 0.133 heuristic across 176 examples. | For `Please bring two water bottles`, the sandbox reported `order`. Intent can assist the assistant, while PAL resolves quantities, exact SKU and authorization. A mixed-language class prediction cannot guarantee a correctly resolved action. |
| Recommendation | A random forest learns from synthetic accepted and rejected offers. Features are hour, SKU, persona, price, stock, preference and recent-order count. Test average precision was 0.832 against 0.564 over 896 rows. | Eligible VAANI options can be ranked for the current stay. A business guest at breakfast with a Chai preference is a useful example. Stock, preference consent and policy still apply. A score of 0.970 on the sample does not mean an individual guest has a 97% chance of accepting. |
| Demand | A random forest regressor learns from synthetic item/day examples with weekday, occupancy, scenario and recent allocation features. Held-out MAE was 1.945 units against 2.099, on 56 rows. | Predictive Operations compares the actual model with the PAL mean using explicitly entered occupancy and conditions. The sandbox example returned about 19.27. The model uses shadow mode operationally and the separate replay measured worse error than the mean. |
| Anomaly | A class-balanced random forest learns from simulated normal and injected incidents. Inputs include allocated units, wastage, delay, count gap, workforce and robot availability. Test F1 was 0.939 against 0.811 across 896 rows. | The sandbox flagged the supplied unusual example. The visible PAL operational alerts are separate rules. Limited labeled field evidence prevents a commercial detection-rate claim. |

## Three presentation sequences

**Three minutes.** Start the prepared profile before entering the room. Open Overview and select **All recorded activity** (40 s). Open Training and run the intent JSON above (45 s). Open the Twin, select the saved **Inventory shortage** run and show 51 versus 68 (55 s). Finish on Governance with the historical backtest (40 s). If an assistant provider is unavailable, this sequence uses local endpoints.

**Seven minutes.** Prepare Reception and a guest invite in separate browser contexts. Ask VAANI `Bring two 500 ml water bottles`, click **Confirm** and open **Live activity**. Ask MAYA `What is hotel occupancy?` (2 min total). In Memory Explorer validate the coffee correction and replay it (1 min). In Training show the test split and run one inference (1 min). In Predictive Operations choose the 1 L water SKU then compare Chai with 18 rooms in normal conditions (1 min). Finish with the saved shortage comparison and Governance backtest (2 min). If speech is unavailable, type the transcript. If the new order cannot be completed, open the prepared trace and its delivered order and inventory events.

**Fifteen minutes.** Start with guest to PAL to CORE architecture and a confirmed guest order (3 min). Open the Worker portal, show **My Day**, **Request Queue** and **Assistant**, ask `Show pending cleaning on the first floor`, and show the outstanding work (2 min). Show overview, source monitor and memory lifecycle (3 min). Show the dataset splits, available v1 inference and v2 lineage (3 min). Compare shortage, open the forecasts and show a saved shadow record (2 min). Close with Governance, eligibility, backtest and what remains for production (2 min). Use prepared evidence when time is tight. In a headless or restricted browser use the provided lists and tables.

## Likely questions

- **What is genuinely AI-powered?** Neural intent classification, recommendation scoring, model demand estimation and anomaly inference are real fitted models. PAL workflow permissions and stock checks, plus some operational alerts, are deterministic.
- **VAANI versus MAYA?** VAANI handles a guest's own stay and requests. MAYA reads scoped Reception data and prepares permitted staff actions. Worker Assistant works with staff tasks and queue scope.
- **Why train our own models? Why not use an LLM for all of it?** Local models use known features, versioned artifacts and independent tests. PAL applies stock, guest scope, payment and confirmation rules every time.
- **Does every interaction retrain the model?** No. Events and feedback go through scoped validation and eligibility, then a bounded training job can create a candidate that requires review.
- **Is the data real?** The judge guests and business history are synthetic. The transactions, fitted artifacts, model inference and reported results were actually executed.
- **What happens to memory after checkout?** The old session loses stay access, and queued cleanup removes private stay evidence on the supported lifecycle. Reception retains aggregate cleanup evidence.
- **How does forecast monitoring work?** Compare a prediction made before the business day closes with later reconciled allocation. The separate historic replay is labeled synthetic. Both use absolute error in units.
- **What makes the Twin intelligent?** It compares baseline and assisted resource policies on a shared workload. ROS 2 separately handles physical simulation, sensor and motion evidence.
- **Why shadow mode?** Run predictions next to the operational baseline while PAL retains control. Compare performance before influencing decisions.
- **What protects guest data?** Role checks, stay-bound consent, scoped database queries, redacted event payloads, expiry and cleanup. Keep tokens and credentials off screen.
- **What if CORE is down?** PAL has supported fallbacks for many operations. Scoped intelligence views report unavailable data and can recover when CORE and PostgreSQL are reachable.
- **What do we need before commercial claims?** Provider validation, privacy review, approved field data, longer monitored operating windows, measured forecast coverage, and monitored physical deployments.

Use English `Bring two 500 ml water bottles`, Hindi `दो कप चाय भेजिए`, Gujarati `એક કોફી મોકલો`, or Hinglish `Ek coffee bhejo please`. A transcript can ask for clarification. Wait for the preview and only then confirm.
