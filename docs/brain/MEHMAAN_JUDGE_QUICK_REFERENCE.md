# MEHMAAN judge quick reference

1. Run `npm.cmd run judge:serve -- --built` from `E:\Mhemaan`.
2. In another terminal run `npm.cmd run judge:prepare`.
3. Open [Reception sign-in](http://127.0.0.1:3056/login). Use the generated password in `.mehmaan/judge/profile.json` and keep it off screen. Worker sign-in uses `rehearsal` and the separate generated Worker password.
4. Open [Command Centre](http://127.0.0.1:3056/core). [CORE readiness](http://127.0.0.1:8056/readyz) checks the isolated service.

| Screen | What to show | Say |
|---|---|---|
| Neural Overview | **Activity window → All recorded activity**. Expand **Data source monitor** and open one recent event. | “A correlation ID connects an action to its operational evidence.” |
| Training Laboratory | **Inference sandbox → Intent recognition**. Paste `{"text":"Please bring two water bottles"}` and click **Run prediction**. | “The fitted model identified an order and the result shows its version.” |
| Memory Explorer | Click an item or correction and show **Evidence inspector**. | “Preferences and corrections have evidence, consent and an expiry.” |
| Brain Evolution | Compare recommendation v1 and v2 in the version history. | “A candidate has its own test evidence and stays in review until approved.” |
| Digital Twin | In **Saved runs** choose **Inventory shortage**. Show 51 baseline and 68 assisted completions out of 72. Then open **Predictive Operations → Water bottle 1 L**. | “The two policies share the workload. The stock outlook uses scoped PAL allocation history.” |
| AI Governance | Expand **Synthetic historical backtest**. | “The simple mean beat the model on this replay. We show the actual result.” |

**Guest prompts**

- English `Bring two 500 ml water bottles`
- Hindi `दो कप चाय भेजिए`
- Gujarati `એક કોફી મોકલો`
- MAYA `What is hotel occupancy?`
- Worker Assistant `Show pending cleaning on the first floor`

**Held-out synthetic v1 scores**

Intent macro F1 **0.848** · Recommendation average precision **0.832** · Demand MAE **1.945 units** · Anomaly F1 **0.939**. See the technical report for baseline and sample counts.

**Fallback**

Use typed prompts or run local inference. Select all recorded activity for stale charts. Use the evidence lists when WebGL 2 is unavailable. Forecast outcomes and drift need later eligible observations. Do not present synthetic hotel activity as actual customers, shadow scores as proven customer demand, or Twin results as physical robot telemetry.

[Presentation guide](MEHMAAN_JUDGE_PRESENTATION_GUIDE.md) · [Technical validation](LIVE_INTELLIGENCE_VALIDATION_REPORT.md)
