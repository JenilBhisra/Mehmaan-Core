"""Run the cloud API and experience collector with shared shutdown."""
import argparse
import os
import signal
from subprocess import Popen, TimeoutExpired
import sys
from threading import Event
from time import monotonic

from .config import Settings

API = ["-m", "uvicorn", "brain.main:app", "--host", "0.0.0.0", "--port", "8051", "--workers", "1",
       "--no-access-log", "--timeout-graceful-shutdown", "15", "--limit-concurrency", "16"]
EXPERIENCE = ["-m", "brain.worker"]
LEARNING = ["-m", "brain.learning.worker"]


def run():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("api-experience", "api", "experience", "learning", "workers"))
    mode = parser.parse_args().mode
    Settings.load()
    single = {"api": API, "experience": EXPERIENCE, "learning": LEARNING}
    if mode in single:
        os.execv(sys.executable, [sys.executable, *single[mode]])

    stop = Event()
    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, lambda *_: stop.set())
    children = []
    try:
        commands = (API, EXPERIENCE) if mode == "api-experience" else (EXPERIENCE, LEARNING)
        for command in commands:
            children.append(Popen([sys.executable, *command]))
        while not stop.wait(0.25):
            if any(child.poll() is not None for child in children):
                return 1
        return 0
    finally:
        for child in children:
            if child.poll() is None:
                child.terminate()
        deadline = monotonic() + 22
        for child in children:
            try:
                child.wait(timeout=max(0, deadline - monotonic()))
            except TimeoutExpired:
                child.kill()
                child.wait()


if __name__ == "__main__":
    sys.exit(run())
