"""Measure cold artifact loads and warm estimator inference over fixed synthetic inputs."""
import argparse
import json
from statistics import median
from time import perf_counter, process_time

from .artifact_transfer import inventory
from .learning.registry import checked_input
from .learning.storage import load_model

SAMPLES = {
    "intent": {"text": "Please send two bottles of water"},
    "recommendation": {"item": "chai", "persona": "business", "price": 25, "stock": 30, "hour": 8,
                       "preferred": True, "recent_orders": 1},
    "demand": {"item": "chai", "weekday": 3, "occupancy": .65, "recent_mean": 12, "last_week": 11,
               "scenario": "normal"},
    "anomaly": {"units": 12, "wastage": 0, "delay": 3, "count_gap": 0, "staff": 3, "robot": False},
}


def measure(row, repeats):
    task = row["model_task"]
    sample = checked_input(task, SAMPLES[task])
    started = perf_counter()
    bundle = load_model(row)
    load_ms = (perf_counter() - started) * 1000
    estimator = bundle["estimator"]
    samples = []
    cpu = process_time()
    for _ in range(repeats):
        start = perf_counter()
        estimator.predict([sample])
        if task != "demand":
            estimator.predict_proba([sample])
        samples.append((perf_counter() - start) * 1000)
    return {"task": task, "model_id": str(row["model_id"]), "version": row["version"],
            "load_ms": round(load_ms, 2), "median_ms": round(median(samples), 2),
            "p95_ms": round(sorted(samples)[int(.95 * (len(samples) - 1))], 2),
            "cpu_seconds": round(process_time() - cpu, 4)}


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scope", nargs=2, default=("hotel", "hotel"))
    parser.add_argument("--repeats", type=int, default=30, choices=range(5, 101), metavar="5–100")
    args = parser.parse_args()
    rows, _ = inventory(args.scope, False)
    active = [row for row in rows if row["status"] == "active"]
    if not active:
        parser.error("No active models in this registry scope")
    print(json.dumps([measure(row, args.repeats) for row in active], indent=2))


if __name__ == "__main__":
    run()
