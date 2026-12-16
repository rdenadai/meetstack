"""Offline tests for the persistent benchmark runner.

These tests intentionally avoid campaign execution, network calls, Docker and
the repository's historical SQLite database. They only validate the local
campaign registry and the configurable isolated-state paths.
"""

import importlib.util
import os
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts" / "benchmark" / "benchmark_runner.py"


class BenchmarkRunnerOfflineTests(unittest.TestCase):
    def load_runner(self, temp_dir: str):
        env = {
            "MEETSTACK_BENCHMARK_DB": str(Path(temp_dir) / "benchmark.db"),
            "MEETSTACK_BENCHMARK_CHECKPOINTS": str(Path(temp_dir) / "checkpoints"),
            "MEETSTACK_BENCHMARK_REPORTS": str(Path(temp_dir) / "reports"),
            "MEETSTACK_BENCHMARK_LOGS": str(Path(temp_dir) / "logs"),
        }
        previous = {key: os.environ.get(key) for key in env}
        os.environ.update(env)
        try:
            spec = importlib.util.spec_from_file_location("meetstack_benchmark_runner_test", RUNNER)
            module = importlib.util.module_from_spec(spec)
            assert spec.loader is not None
            spec.loader.exec_module(module)
            return module
        finally:
            for key, value in previous.items():
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value

    def test_campaign_registry_is_complete_and_free_provider_allowlist_is_nonempty(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            runner = self.load_runner(temp_dir)

        self.assertEqual(set(runner.CAMPAIGNS), {f"SIM-{index:02d}" for index in range(9)})
        self.assertTrue(runner.FREE_PROVIDERS)
        self.assertTrue(all(provider.startswith("opencode/") for provider in runner.FREE_PROVIDERS))

    def test_state_transitions_reject_invalid_transition(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            runner = self.load_runner(temp_dir)

        self.assertIn(runner.BenchmarkState.PREPARING, runner.VALID_TRANSITIONS[runner.BenchmarkState.PENDING])
        self.assertNotIn(runner.BenchmarkState.COMPLETED, runner.VALID_TRANSITIONS[runner.BenchmarkState.PENDING])


if __name__ == "__main__":
    unittest.main()
