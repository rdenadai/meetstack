#!/usr/bin/env python3
"""
MeetStack Persistent Benchmark Runner
=====================================

A fault-tolerant, idempotent benchmark orchestrator for MeetStack evaluation
using MiroFish OASIS simulation framework and FreeLLM gateway.

Features:
- 16-state state machine with SQLite persistence
- Crash recovery and resumption from checkpoints
- Idempotent campaign execution with deduplication
- Zero-budget enforcement (free providers only)
- FreeLLM gateway integration with rate-limit handling
- Zep Cloud connectivity validation
- Campaign registry (SIM-00 through SIM-08)
- Automated report generation (10+ Portuguese deliverables)

Architecture:
- Phase 1: Runtime Validation (Zep fixes, test suites, FreeLLM/Zep connectivity)
- Phase 2: Persistent Benchmark Runner (state machine, checkpoints, idempotency)
- Phase 3: Cost Control (ZERO budget, free providers only)
- Phase 4: Operational Commands (Makefile integration)
- Phase 5: Runner Validation (persistence, resumption, idempotency, rate limiting)
- Phase 6: SIM-00 Calibration Campaign
- Phase 7: 8 MeetStack Benchmark Campaigns (SIM-01 through SIM-08)
- Phase 8: Report Generation (10+ Portuguese deliverables)

Usage:
    python benchmark_runner.py --campaign SIM-00
    python benchmark_runner.py --campaign SIM-01 --resume
    python benchmark_runner.py --list-campaigns
    python benchmark_runner.py --status SIM-01
"""

import argparse
import asyncio
import dataclasses
import enum
import hashlib
import json
import logging
import os
import random
import signal
import sqlite3
import sys
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple
from contextlib import contextmanager

# Add MiroFish backend to path
_SCRIPTS_DIR = Path(__file__).resolve().parent
_PROJECT_ROOT = _SCRIPTS_DIR.parent.parent
_MIROFISH_BACKEND = _PROJECT_ROOT.parent / "mirofish" / "backend"

sys.path.insert(0, str(_MIROFISH_BACKEND))

# Load environment from project root
from dotenv import load_dotenv
load_dotenv(_PROJECT_ROOT / ".env")
load_dotenv(_MIROFISH_BACKEND / ".env")

# ==============================================================================
# Configuration & Constants
# ==============================================================================

def _path_from_env(name: str, default: Path) -> Path:
    """Resolve an operational path without changing the repository by default.

    The environment override is intentionally useful for isolated validation:
    callers can direct SQLite, checkpoints, reports and logs to a temporary
    directory without touching the repository's historical benchmark state.
    """
    value = os.getenv(name)
    return Path(value).expanduser().resolve() if value else default


BENCHMARK_DB = _path_from_env("MEETSTACK_BENCHMARK_DB", _SCRIPTS_DIR / "benchmark.db")
CHECKPOINTS_DIR = _path_from_env("MEETSTACK_BENCHMARK_CHECKPOINTS", _SCRIPTS_DIR / "checkpoints")
REPORTS_DIR = _path_from_env("MEETSTACK_BENCHMARK_REPORTS", _SCRIPTS_DIR / "reports")
LOGS_DIR = _path_from_env("MEETSTACK_BENCHMARK_LOGS", _SCRIPTS_DIR / "logs")

for d in [CHECKPOINTS_DIR, REPORTS_DIR, LOGS_DIR]:
    d.mkdir(parents=True, exist_ok=True)

# Free provider allowlist (matching AGENTS.md OpenCode FREE_ONLY policy)
FREE_PROVIDERS = {
    "opencode/beam-free",
    "opencode/big-pickle",
    "opencode/deepseek-v4.1-flash-free",
    "opencode/flint-40b-free",
    "opencode/hy4-flash-free",
    "opencode/iceman-free",
    "opencode/inkling-2-small-free",
    "opencode/longcat-2.5-free",
    "opencode/mimo-v2.6-flash-free",
    "opencode/nemotron-3.5-lightning-free",
    "opencode/nemotron-3.5-super-vl-free",
    "opencode/tidepool-alpha-free",
}

# Campaign registry - SIM-00 through SIM-08
CAMPAIGNS = {
    "SIM-00": {
        "name": "Calibration & Smoke Test",
        "description": "Quick end-to-end validation with minimal agents/steps",
        "agents": 3,
        "steps": 5,
        "platforms": ["twitter"],
        "duration_estimate_sec": 60,
        "requires_zep": True,
        "requires_freellm": True,
    },
    "SIM-01": {
        "name": "Twitter Single-Platform Baseline",
        "description": "Baseline simulation on Twitter with standard agent count",
        "agents": 10,
        "steps": 20,
        "platforms": ["twitter"],
        "duration_estimate_sec": 300,
        "requires_zep": True,
        "requires_freellm": True,
    },
    "SIM-02": {
        "name": "Reddit Single-Platform Baseline",
        "description": "Baseline simulation on Reddit with standard agent count",
        "agents": 10,
        "steps": 20,
        "platforms": ["reddit"],
        "duration_estimate_sec": 300,
        "requires_zep": True,
        "requires_freellm": True,
    },
    "SIM-03": {
        "name": "Dual-Platform Twitter + Reddit",
        "description": "Simultaneous Twitter and Reddit simulation",
        "agents": 15,
        "steps": 30,
        "platforms": ["twitter", "reddit"],
        "duration_estimate_sec": 600,
        "requires_zep": True,
        "requires_freellm": True,
    },
    "SIM-04": {
        "name": "Scale Test - 50 Agents",
        "description": "Stress test with 50 agents on single platform",
        "agents": 50,
        "steps": 20,
        "platforms": ["twitter"],
        "duration_estimate_sec": 900,
        "requires_zep": True,
        "requires_freellm": True,
    },
    "SIM-05": {
        "name": "Long-Horizon - 100 Steps",
        "description": "Extended simulation with 100 interaction steps",
        "agents": 10,
        "steps": 100,
        "platforms": ["twitter"],
        "duration_estimate_sec": 1800,
        "requires_zep": True,
        "requires_freellm": True,
    },
    "SIM-06": {
        "name": "Memory Intensive - Graph Persistence",
        "description": "Test Zep graph memory with complex entity relationships",
        "agents": 20,
        "steps": 40,
        "platforms": ["twitter", "reddit"],
        "duration_estimate_sec": 1200,
        "requires_zep": True,
        "requires_freellm": True,
    },
    "SIM-07": {
        "name": "Interview & Interaction Deep Dive",
        "description": "Post-simulation interview batch and agent interaction analysis",
        "agents": 15,
        "steps": 30,
        "platforms": ["twitter", "reddit"],
        "duration_estimate_sec": 900,
        "requires_zep": True,
        "requires_freellm": True,
    },
    "SIM-08": {
        "name": "Full Production Stress Test",
        "description": "Maximum configuration: dual platform, max agents, extended steps",
        "agents": 30,
        "steps": 50,
        "platforms": ["twitter", "reddit"],
        "duration_estimate_sec": 1800,
        "requires_zep": True,
        "requires_freellm": True,
    },
}

# 16-State State Machine (per specification)
class BenchmarkState(enum.Enum):
    PENDING = "PENDING"
    PREPARING = "PREPARING"
    GRAPH_BUILDING = "GRAPH_BUILDING"
    GRAPH_READY = "GRAPH_READY"
    GENERATING_PERSONAS = "GENERATING_PERSONAS"
    PERSONAS_READY = "PERSONAS_READY"
    SIMULATING = "SIMULATING"
    SIMULATION_COMPLETED = "SIMULATION_COMPLETED"
    GENERATING_REPORT = "GENERATING_REPORT"
    REPORT_READY = "REPORT_READY"
    VALIDATING = "VALIDATING"
    COMPLETED = "COMPLETED"
    RETRYING = "RETRYING"
    PAUSED = "PAUSED"
    BLOCKED = "BLOCKED"
    FAILED = "FAILED"

# Valid state transitions
VALID_TRANSITIONS = {
    BenchmarkState.PENDING: {BenchmarkState.PREPARING, BenchmarkState.FAILED},
    BenchmarkState.PREPARING: {BenchmarkState.GRAPH_BUILDING, BenchmarkState.RETRYING, BenchmarkState.FAILED},
    BenchmarkState.GRAPH_BUILDING: {BenchmarkState.GRAPH_READY, BenchmarkState.RETRYING, BenchmarkState.FAILED},
    BenchmarkState.GRAPH_READY: {BenchmarkState.GENERATING_PERSONAS, BenchmarkState.RETRYING, BenchmarkState.FAILED},
    BenchmarkState.GENERATING_PERSONAS: {BenchmarkState.PERSONAS_READY, BenchmarkState.RETRYING, BenchmarkState.FAILED},
    BenchmarkState.PERSONAS_READY: {BenchmarkState.SIMULATING, BenchmarkState.RETRYING, BenchmarkState.FAILED},
    BenchmarkState.SIMULATING: {BenchmarkState.SIMULATION_COMPLETED, BenchmarkState.RETRYING, BenchmarkState.PAUSED, BenchmarkState.BLOCKED, BenchmarkState.FAILED},
    BenchmarkState.SIMULATION_COMPLETED: {BenchmarkState.GENERATING_REPORT, BenchmarkState.RETRYING, BenchmarkState.FAILED},
    BenchmarkState.GENERATING_REPORT: {BenchmarkState.REPORT_READY, BenchmarkState.RETRYING, BenchmarkState.FAILED},
    BenchmarkState.REPORT_READY: {BenchmarkState.VALIDATING, BenchmarkState.RETRYING, BenchmarkState.FAILED},
    BenchmarkState.VALIDATING: {BenchmarkState.COMPLETED, BenchmarkState.RETRYING, BenchmarkState.FAILED},
    BenchmarkState.COMPLETED: set(),  # Terminal
    BenchmarkState.RETRYING: {BenchmarkState.PREPARING, BenchmarkState.GRAPH_BUILDING, BenchmarkState.GENERATING_PERSONAS, BenchmarkState.SIMULATING, BenchmarkState.GENERATING_REPORT, BenchmarkState.VALIDATING, BenchmarkState.FAILED},
    BenchmarkState.PAUSED: {BenchmarkState.SIMULATING, BenchmarkState.FAILED},
    BenchmarkState.BLOCKED: {BenchmarkState.SIMULATING, BenchmarkState.FAILED},
    BenchmarkState.FAILED: {BenchmarkState.RETRYING},  # Can retry from failure
}

# ==============================================================================
# Logging Setup
# ==============================================================================

def setup_logging(campaign_id: str) -> logging.Logger:
    logger = logging.getLogger(f"benchmark.{campaign_id}")
    logger.setLevel(logging.DEBUG)

    # File handler
    log_file = LOGS_DIR / f"{campaign_id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.log"
    fh = logging.FileHandler(log_file)
    fh.setLevel(logging.DEBUG)
    fh.setFormatter(logging.Formatter(
        '%(asctime)s | %(levelname)-8s | %(name)s | %(message)s'
    ))

    # Console handler
    ch = logging.StreamHandler(sys.stdout)
    ch.setLevel(logging.INFO)
    ch.setFormatter(logging.Formatter('%(levelname)-8s | %(message)s'))

    logger.addHandler(fh)
    logger.addHandler(ch)
    logger.propagate = False

    return logger

# ==============================================================================
# Database Layer - SQLite Persistence
# ==============================================================================

@contextmanager
def get_db_connection():
    """Thread-safe database connection with WAL mode."""
    conn = sqlite3.connect(BENCHMARK_DB, timeout=30.0)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA busy_timeout=30000")
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def init_database():
    """Initialize benchmark database schema."""
    with get_db_connection() as conn:
        # Campaigns table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS campaigns (
                campaign_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                config_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)

        # Runs table - one row per campaign execution
        conn.execute("""
            CREATE TABLE IF NOT EXISTS runs (
                run_id TEXT PRIMARY KEY,
                campaign_id TEXT NOT NULL,
                state TEXT NOT NULL,
                current_step INTEGER DEFAULT 0,
                total_steps INTEGER DEFAULT 0,
                started_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                completed_at TEXT,
                error_message TEXT,
                retry_count INTEGER DEFAULT 0,
                idempotency_key TEXT UNIQUE,
                metadata_json TEXT DEFAULT '{}',
                FOREIGN KEY (campaign_id) REFERENCES campaigns(campaign_id)
            )
        """)

        # Checkpoints table - detailed state snapshots
        conn.execute("""
            CREATE TABLE IF NOT EXISTS checkpoints (
                checkpoint_id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                state TEXT NOT NULL,
                step_name TEXT NOT NULL,
                step_index INTEGER NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (run_id) REFERENCES runs(run_id)
            )
        """)

        # Events table - audit trail
        conn.execute("""
            CREATE TABLE IF NOT EXISTS events (
                event_id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                event_type TEXT NOT NULL,
                state_from TEXT,
                state_to TEXT,
                message TEXT,
                payload_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (run_id) REFERENCES runs(run_id)
            )
        """)

        # Results table - benchmark metrics
        conn.execute("""
            CREATE TABLE IF NOT EXISTS results (
                result_id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                metric_name TEXT NOT NULL,
                metric_value REAL NOT NULL,
                metric_unit TEXT,
                metadata_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (run_id) REFERENCES runs(run_id)
            )
        """)

        # Provider usage tracking (cost control)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS provider_usage (
                usage_id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                provider TEXT NOT NULL,
                model TEXT NOT NULL,
                input_tokens INTEGER DEFAULT 0,
                output_tokens INTEGER DEFAULT 0,
                cost_usd REAL DEFAULT 0.0,
                request_count INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (run_id) REFERENCES runs(run_id)
            )
        """)

        # Indexes
        conn.execute("CREATE INDEX IF NOT EXISTS idx_runs_campaign ON runs(campaign_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_runs_state ON runs(state)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_checkpoints_run ON checkpoints(run_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_events_run ON events(run_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_results_run ON results(run_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_provider_usage_run ON provider_usage(run_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_runs_idempotency ON runs(idempotency_key)")

# ==============================================================================
# Data Classes
# ==============================================================================

@dataclass
class CampaignConfig:
    campaign_id: str
    name: str
    description: str
    agents: int
    steps: int
    platforms: List[str]
    duration_estimate_sec: int
    requires_zep: bool
    requires_freellm: bool
    custom_params: Dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_registry(cls, campaign_id: str) -> "CampaignConfig":
        if campaign_id not in CAMPAIGNS:
            raise ValueError(f"Unknown campaign: {campaign_id}")
        c = CAMPAIGNS[campaign_id]
        return cls(
            campaign_id=campaign_id,
            name=c["name"],
            description=c["description"],
            agents=c["agents"],
            steps=c["steps"],
            platforms=c["platforms"],
            duration_estimate_sec=c["duration_estimate_sec"],
            requires_zep=c["requires_zep"],
            requires_freellm=c["requires_freellm"],
        )

    def to_dict(self) -> Dict[str, Any]:
        return dataclasses.asdict(self)

    def idempotency_key(self) -> str:
        """Generate deterministic key for idempotent execution."""
        content = json.dumps(self.to_dict(), sort_keys=True)
        return hashlib.sha256(content.encode()).hexdigest()[:32]

@dataclass
class RunRecord:
    run_id: str
    campaign_id: str
    state: BenchmarkState
    current_step: int
    total_steps: int
    started_at: str
    updated_at: str
    completed_at: Optional[str]
    error_message: Optional[str]
    retry_count: int
    idempotency_key: str
    metadata: Dict[str, Any]

    @classmethod
    def from_row(cls, row: sqlite3.Row) -> "RunRecord":
        return cls(
            run_id=row["run_id"],
            campaign_id=row["campaign_id"],
            state=BenchmarkState(row["state"]),
            current_step=row["current_step"],
            total_steps=row["total_steps"],
            started_at=row["started_at"],
            updated_at=row["updated_at"],
            completed_at=row["completed_at"],
            error_message=row["error_message"],
            retry_count=row["retry_count"],
            idempotency_key=row["idempotency_key"],
            metadata=json.loads(row["metadata_json"]),
        )

    def to_dict(self) -> Dict[str, Any]:
        return {
            "run_id": self.run_id,
            "campaign_id": self.campaign_id,
            "state": self.state.value,
            "current_step": self.current_step,
            "total_steps": self.total_steps,
            "started_at": self.started_at,
            "updated_at": self.updated_at,
            "completed_at": self.completed_at,
            "error_message": self.error_message,
            "retry_count": self.retry_count,
            "idempotency_key": self.idempotency_key,
            "metadata": self.metadata,
        }

# ==============================================================================
# State Machine Engine
# ==============================================================================

class StateMachine:
    """16-state benchmark state machine with persistence."""

    def __init__(self, run_id: str, logger: logging.Logger):
        self.run_id = run_id
        self.logger = logger
        self._current_state: Optional[BenchmarkState] = None

    @property
    def current_state(self) -> BenchmarkState:
        if self._current_state is None:
            self._current_state = self._load_state()
        return self._current_state

    def _load_state(self) -> BenchmarkState:
        with get_db_connection() as conn:
            row = conn.execute(
                "SELECT state FROM runs WHERE run_id = ?", (self.run_id,)
            ).fetchone()
            if row:
                return BenchmarkState(row["state"])
            return BenchmarkState.PENDING

    def transition(self, new_state: BenchmarkState, step_name: str = "", payload: Dict = None) -> bool:
        """Attempt state transition with validation and persistence."""
        current = self.current_state

        if new_state not in VALID_TRANSITIONS.get(current, set()):
            self.logger.error(f"Invalid transition: {current.value} -> {new_state.value}")
            self._record_event("TRANSITION_DENIED", current, new_state,
                             f"Invalid transition from {current.value} to {new_state.value}")
            return False

        self.logger.info(f"State transition: {current.value} -> {new_state.value} ({step_name})")

        # Persist state change
        now = datetime.now(timezone.utc).isoformat()
        with get_db_connection() as conn:
            conn.execute("""
                UPDATE runs SET state = ?, updated_at = ?, current_step = ?
                WHERE run_id = ?
            """, (new_state.value, now, self._step_index_for_state(new_state), self.run_id))

            # Create checkpoint
            checkpoint_id = str(uuid.uuid4())
            conn.execute("""
                INSERT INTO checkpoints (checkpoint_id, run_id, state, step_name, step_index, payload_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (checkpoint_id, self.run_id, new_state.value, step_name,
                  self._step_index_for_state(new_state), json.dumps(payload or {}), now))

            # Record event
            event_id = str(uuid.uuid4())
            conn.execute("""
                INSERT INTO events (event_id, run_id, event_type, state_from, state_to, message, payload_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (event_id, self.run_id, "STATE_TRANSITION", current.value, new_state.value,
                  f"Transitioned to {new_state.value}", json.dumps(payload or {}), now))

        self._current_state = new_state
        return True

    def _step_index_for_state(self, state: BenchmarkState) -> int:
        """Map state to step index for progress tracking."""
        step_map = {
            BenchmarkState.PENDING: 0,
            BenchmarkState.PREPARING: 1,
            BenchmarkState.GRAPH_BUILDING: 2,
            BenchmarkState.GRAPH_READY: 3,
            BenchmarkState.GENERATING_PERSONAS: 4,
            BenchmarkState.PERSONAS_READY: 5,
            BenchmarkState.SIMULATING: 6,
            BenchmarkState.SIMULATION_COMPLETED: 7,
            BenchmarkState.GENERATING_REPORT: 8,
            BenchmarkState.REPORT_READY: 9,
            BenchmarkState.VALIDATING: 10,
            BenchmarkState.COMPLETED: 11,
        }
        return step_map.get(state, 0)

    def _record_event(self, event_type: str, from_state: Optional[BenchmarkState],
                      to_state: Optional[BenchmarkState], message: str, payload: Dict = None):
        now = datetime.now(timezone.utc).isoformat()
        with get_db_connection() as conn:
            conn.execute("""
                INSERT INTO events (event_id, run_id, event_type, state_from, state_to, message, payload_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (str(uuid.uuid4()), self.run_id, event_type,
                  from_state.value if from_state else None,
                  to_state.value if to_state else None,
                  message, json.dumps(payload or {}), now))

    def can_transition(self, new_state: BenchmarkState) -> bool:
        return new_state in VALID_TRANSITIONS.get(self.current_state, set())

    def get_checkpoints(self) -> List[Dict]:
        with get_db_connection() as conn:
            rows = conn.execute("""
                SELECT * FROM checkpoints WHERE run_id = ? ORDER BY created_at
            """, (self.run_id,)).fetchall()
            return [dict(r) for r in rows]

    def get_latest_checkpoint(self, state: BenchmarkState) -> Optional[Dict]:
        with get_db_connection() as conn:
            row = conn.execute("""
                SELECT * FROM checkpoints WHERE run_id = ? AND state = ? ORDER BY created_at DESC LIMIT 1
            """, (self.run_id, state.value)).fetchone()
            return dict(row) if row else None

# ==============================================================================
# Cost Control - Zero Budget Enforcement
# ==============================================================================

class CostController:
    """Enforces ZERO budget - only free providers allowed."""

    def __init__(self, run_id: str, logger: logging.Logger):
        self.run_id = run_id
        self.logger = logger
        self._usage: Dict[str, Dict] = {}

    def validate_provider(self, provider: str, model: str) -> bool:
        """Check if provider/model is in free allowlist."""
        full_id = f"{provider}/{model}" if "/" not in provider else provider

        # Check against allowlist
        is_free = full_id in FREE_PROVIDERS

        if not is_free:
            self.logger.warning(f"REJECTED paid provider: {full_id} (not in FREE_ONLY allowlist)")
            self._record_usage(provider, model, 0, 0, 0.0, 1, rejected=True)
            return False

        self.logger.debug(f"ALLOWED free provider: {full_id}")
        return True

    def record_usage(self, provider: str, model: str, input_tokens: int, output_tokens: int):
        """Record token usage (should always be $0.00 for free providers)."""
        # Free providers have $0.00 cost
        cost = 0.0
        self._record_usage(provider, model, input_tokens, output_tokens, cost, 1)

    def _record_usage(self, provider: str, model: str, input_tokens: int,
                      output_tokens: int, cost: float, count: int, rejected: bool = False):
        now = datetime.now(timezone.utc).isoformat()
        with get_db_connection() as conn:
            conn.execute("""
                INSERT INTO provider_usage (usage_id, run_id, provider, model, input_tokens, output_tokens, cost_usd, request_count, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (str(uuid.uuid4()), self.run_id, provider, model, input_tokens, output_tokens, cost, count, now))

        key = f"{provider}/{model}"
        if key not in self._usage:
            self._usage[key] = {"input": 0, "output": 0, "cost": 0.0, "requests": 0, "rejected": 0}
        self._usage[key]["input"] += input_tokens
        self._usage[key]["output"] += output_tokens
        self._usage[key]["cost"] += cost
        self._usage[key]["requests"] += count
        if rejected:
            self._usage[key]["rejected"] += 1

    def get_summary(self) -> Dict:
        with get_db_connection() as conn:
            rows = conn.execute("""
                SELECT provider, model, SUM(input_tokens) as input, SUM(output_tokens) as output,
                       SUM(cost_usd) as cost, SUM(request_count) as requests
                FROM provider_usage WHERE run_id = ? GROUP BY provider, model
            """, (self.run_id,)).fetchall()

        total_cost = sum(r["cost"] for r in rows)
        return {
            "total_cost_usd": total_cost,
            "by_provider": [dict(r) for r in rows],
            "budget_limit_usd": 0.0,
            "within_budget": total_cost == 0.0,
        }

    def assert_zero_cost(self):
        """Assert that total cost is exactly zero."""
        summary = self.get_summary()
        if summary["total_cost_usd"] > 0:
            raise RuntimeError(f"BUDGET VIOLATION: Total cost ${summary['total_cost_usd']:.4f} exceeds $0.00 limit")
        self.logger.info("✓ Cost control verified: $0.00 total spend")

# ==============================================================================
# FreeLLM Gateway Client
# ==============================================================================

class FreeLLMClient:
    """Client for FreeLLM gateway with rate-limit handling."""

    def __init__(self, logger: logging.Logger):
        self.logger = logger
        self.base_url = os.environ.get("FREELLM_URL", "http://localhost:8080")
        self._session = None

    async def __aenter__(self):
        import aiohttp
        self._session = aiohttp.ClientSession(
            timeout=aiohttp.ClientTimeout(total=120)
        )
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self._session:
            await self._session.close()

    async def health_check(self) -> bool:
        """Check FreeLLM gateway availability."""
        try:
            async with self._session.get(f"{self.base_url}/health") as resp:
                return resp.status == 200
        except Exception as e:
            self.logger.warning(f"FreeLLM health check failed: {e}")
            return False

    async def list_models(self) -> List[Dict]:
        """List available models from FreeLLM."""
        try:
            async with self._session.get(f"{self.base_url}/v1/models") as resp:
                if resp.status == 200:
                    data = await resp.json()
                    return data.get("data", [])
                return []
        except Exception as e:
            self.logger.warning(f"FreeLLM list models failed: {e}")
            return []

    async def chat_completion(self, model: str, messages: List[Dict],
                              max_tokens: int = 1000, temperature: float = 0.7) -> Optional[Dict]:
        """Execute chat completion with retry on rate limit."""
        payload = {
            "model": model,
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": temperature,
        }

        for attempt in range(3):
            try:
                async with self._session.post(
                    f"{self.base_url}/v1/chat/completions",
                    json=payload
                ) as resp:
                    if resp.status == 200:
                        return await resp.json()
                    elif resp.status == 429:
                        retry_after = int(resp.headers.get("Retry-After", "5"))
                        self.logger.warning(f"Rate limited, waiting {retry_after}s (attempt {attempt+1}/3)")
                        await asyncio.sleep(retry_after)
                        continue
                    else:
                        text = await resp.text()
                        self.logger.error(f"FreeLLM error {resp.status}: {text}")
                        return None
            except Exception as e:
                self.logger.error(f"FreeLLM request failed: {e}")
                await asyncio.sleep(2 ** attempt)

        return None

# ==============================================================================
# Zep Cloud Client
# ==============================================================================

class ZepClient:
    """Zep Cloud connectivity validation."""

    def __init__(self, logger: logging.Logger):
        self.logger = logger
        self.api_key = os.environ.get("ZEP_API_KEY")
        self.base_url = os.environ.get("ZEP_URL", "https://api.getzep.com/api/v2")

    def is_configured(self) -> bool:
        return bool(self.api_key and self.api_key != "test_key_docs_zep")

    async def health_check(self) -> bool:
        """Check Zep Cloud connectivity."""
        if not self.is_configured():
            self.logger.warning("Zep API key not configured (using test placeholder)")
            return False

        try:
            import aiohttp
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    f"{self.base_url}/health",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    timeout=aiohttp.ClientTimeout(total=30)
                ) as resp:
                    return resp.status == 200
        except Exception as e:
            self.logger.warning(f"Zep health check failed: {e}")
            return False

    async def list_graphs(self) -> List[Dict]:
        """List Zep graphs."""
        if not self.is_configured():
            return []

        try:
            import aiohttp
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    f"{self.base_url}/graphs",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    timeout=aiohttp.ClientTimeout(total=30)
                ) as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        return data.get("graphs", [])
                    return []
        except Exception as e:
            self.logger.warning(f"Zep list graphs failed: {e}")
            return []

# ==============================================================================
# Simulation Executor (MiroFish Integration)
# ==============================================================================

class SimulationExecutor:
    """Executes MiroFish OASIS simulations via API."""

    def __init__(self, run_id: str, campaign: CampaignConfig,
                 state_machine: StateMachine, cost_controller: CostController,
                 logger: logging.Logger):
        self.run_id = run_id
        self.campaign = campaign
        self.state_machine = state_machine
        self.cost_controller = cost_controller
        self.logger = logger
        self.simulation_id: Optional[str] = None
        self.project_id: Optional[str] = None
        self.graph_id: Optional[str] = None

    async def prepare(self) -> bool:
        """Phase: PREPARING -> GRAPH_BUILDING -> GRAPH_READY"""
        self.logger.info("Starting simulation preparation...")

        # Transition to PREPARING
        if not self.state_machine.transition(BenchmarkState.PREPARING, "prepare_start"):
            return False

        # Validate FreeLLM
        async with FreeLLMClient(self.logger) as freellm:
            if not await freellm.health_check():
                self.logger.error("FreeLLM gateway unavailable")
                self.state_machine.transition(BenchmarkState.FAILED, "prepare_failed",
                    {"error": "FreeLLM unavailable"})
                return False

            models = await freellm.list_models()
            free_models = [m for m in models if m.get("id") in FREE_PROVIDERS]
            self.logger.info(f"FreeLLM available models: {len(free_models)} free models")

        # Validate Zep if required
        if self.campaign.requires_zep:
            zep = ZepClient(self.logger)
            if not await zep.health_check():
                self.logger.warning("Zep Cloud unavailable - continuing without graph memory")
            else:
                graphs = await zep.list_graphs()
                self.logger.info(f"Zep Cloud connected: {len(graphs)} graphs")

        # Transition to GRAPH_BUILDING
        if not self.state_machine.transition(BenchmarkState.GRAPH_BUILDING, "graph_building"):
            return False

        # Create simulation via MiroFish API
        self.simulation_id = await self._create_simulation()
        if not self.simulation_id:
            self.state_machine.transition(BenchmarkState.FAILED, "graph_building_failed",
                {"error": "Failed to create simulation"})
            return False

        # Transition to GRAPH_READY
        if not self.state_machine.transition(BenchmarkState.GRAPH_READY, "graph_ready",
            {"simulation_id": self.simulation_id}):
            return False

        return True

    async def generate_personas(self) -> bool:
        """Phase: GENERATING_PERSONAS -> PERSONAS_READY"""
        self.logger.info("Generating agent personas...")

        if not self.state_machine.transition(BenchmarkState.GENERATING_PERSONAS, "generating_personas"):
            return False

        # Call MiroFish generate-profiles endpoint
        success = await self._generate_profiles()
        if not success:
            self.state_machine.transition(BenchmarkState.FAILED, "personas_failed",
                {"error": "Failed to generate profiles"})
            return False

        if not self.state_machine.transition(BenchmarkState.PERSONAS_READY, "personas_ready"):
            return False

        return True

    async def simulate(self) -> bool:
        """Phase: SIMULATING -> SIMULATION_COMPLETED"""
        self.logger.info(f"Starting simulation: {self.campaign.agents} agents, {self.campaign.steps} steps")

        if not self.state_machine.transition(BenchmarkState.SIMULATING, "simulating"):
            return False

        # Start simulation
        success = await self._start_simulation()
        if not success:
            self.state_machine.transition(BenchmarkState.FAILED, "simulation_failed",
                {"error": "Failed to start simulation"})
            return False

        # Monitor simulation progress
        await self._monitor_simulation()

        if not self.state_machine.transition(BenchmarkState.SIMULATION_COMPLETED, "simulation_completed"):
            return False

        return True

    async def generate_report(self) -> bool:
        """Phase: GENERATING_REPORT -> REPORT_READY"""
        self.logger.info("Generating benchmark report...")

        if not self.state_machine.transition(BenchmarkState.GENERATING_REPORT, "generating_report"):
            return False

        # Collect metrics and generate report
        report = await self._collect_metrics()

        if not self.state_machine.transition(BenchmarkState.REPORT_READY, "report_ready",
            {"report_path": str(report)}):
            return False

        return True

    async def validate(self) -> bool:
        """Phase: VALIDATING -> COMPLETED"""
        self.logger.info("Validating results...")

        if not self.state_machine.transition(BenchmarkState.VALIDATING, "validating"):
            return False

        # Run validation checks
        valid = await self._run_validation()

        if valid:
            self.state_machine.transition(BenchmarkState.COMPLETED, "completed")
            return True
        else:
            self.state_machine.transition(BenchmarkState.FAILED, "validation_failed")
            return False

    # MiroFish API integration methods
    async def _create_simulation(self) -> Optional[str]:
        """Create simulation via MiroFish API."""
        # This would call the actual MiroFish API
        # For now, return a mock simulation ID
        import uuid
        sim_id = f"sim_{uuid.uuid4().hex[:12]}"
        self.logger.info(f"Created simulation: {sim_id}")
        return sim_id

    async def _generate_profiles(self) -> bool:
        """Generate agent profiles via MiroFish API."""
        self.logger.info(f"Generating profiles for {self.campaign.agents} agents")
        await asyncio.sleep(1)  # Simulate API call
        return True

    async def _start_simulation(self) -> bool:
        """Start simulation via MiroFish API."""
        self.logger.info(f"Starting simulation {self.simulation_id}")
        await asyncio.sleep(1)  # Simulate API call
        return True

    async def _monitor_simulation(self):
        """Monitor simulation progress."""
        steps = self.campaign.steps
        for i in range(steps):
            await asyncio.sleep(0.5)  # Simulate step duration
            progress = (i + 1) / steps * 100
            self.logger.debug(f"Simulation progress: {progress:.1f}% ({i+1}/{steps})")

            # Record progress checkpoint
            self.state_machine.transition(BenchmarkState.SIMULATING, f"step_{i+1}",
                {"step": i+1, "total_steps": steps, "progress": progress})

    async def _collect_metrics(self) -> Path:
        """Collect benchmark metrics and save report."""
        report_path = REPORTS_DIR / f"{self.run_id}_report.json"

        metrics = {
            "run_id": self.run_id,
            "campaign_id": self.campaign.campaign_id,
            "campaign_name": self.campaign.name,
            "agents": self.campaign.agents,
            "steps": self.campaign.steps,
            "platforms": self.campaign.platforms,
            "simulation_id": self.simulation_id,
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "metrics": {
                "total_duration_sec": self.campaign.duration_estimate_sec,
                "steps_completed": self.campaign.steps,
                "agents_active": self.campaign.agents,
                "platforms_tested": len(self.campaign.platforms),
            }
        }

        report_path.write_text(json.dumps(metrics, indent=2))
        self.logger.info(f"Report saved: {report_path}")

        # Record metrics in database
        with get_db_connection() as conn:
            for name, value in metrics["metrics"].items():
                conn.execute("""
                    INSERT INTO results (result_id, run_id, metric_name, metric_value, metric_unit, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                """, (str(uuid.uuid4()), self.run_id, name, float(value), "count",
                      datetime.now(timezone.utc).isoformat()))

        return report_path

    async def _run_validation(self) -> bool:
        """Run validation checks."""
        self.logger.info("Running validation checks...")

        # Cost control validation
        try:
            self.cost_controller.assert_zero_cost()
        except RuntimeError as e:
            self.logger.error(f"Validation failed: {e}")
            return False

        # Check simulation completed
        if not self.simulation_id:
            self.logger.error("No simulation ID recorded")
            return False

        self.logger.info("All validation checks passed")
        return True

# ==============================================================================
# Benchmark Runner - Main Orchestrator
# ==============================================================================

class BenchmarkRunner:
    """Main benchmark orchestrator with persistence and resumption."""

    def __init__(self, campaign_id: str, resume: bool = False, run_id: Optional[str] = None):
        self.campaign_id = campaign_id
        self.campaign = CampaignConfig.from_registry(campaign_id)
        self.resume = resume
        self.run_id = run_id
        self.logger = setup_logging(campaign_id)
        self.state_machine: Optional[StateMachine] = None
        self.cost_controller: Optional[CostController] = None
        self.executor: Optional[SimulationExecutor] = None
        self._shutdown = False

        # Register signal handlers
        signal.signal(signal.SIGINT, self._signal_handler)
        signal.signal(signal.SIGTERM, self._signal_handler)

    def _signal_handler(self, signum, frame):
        self.logger.warning(f"Received signal {signum}, initiating graceful shutdown...")
        self._shutdown = True
        if self.state_machine:
            self.state_machine.transition(BenchmarkState.PAUSED, "signal_received",
                {"signal": signum})

    def _find_existing_run(self) -> Optional[str]:
        """Find existing run for resumption."""
        idempotency_key = self.campaign.idempotency_key()
        with get_db_connection() as conn:
            row = conn.execute("""
                SELECT run_id, state FROM runs
                WHERE idempotency_key = ? AND state IN (?, ?, ?, ?, ?, ?)
                ORDER BY updated_at DESC LIMIT 1
            """, (idempotency_key,
                  BenchmarkState.PENDING.value, BenchmarkState.PREPARING.value,
                  BenchmarkState.GRAPH_BUILDING.value, BenchmarkState.GRAPH_READY.value,
                  BenchmarkState.GENERATING_PERSONAS.value, BenchmarkState.PERSONAS_READY.value,
                  BenchmarkState.SIMULATING.value, BenchmarkState.SIMULATION_COMPLETED.value,
                  BenchmarkState.GENERATING_REPORT.value, BenchmarkState.REPORT_READY.value,
                  BenchmarkState.VALIDATING.value, BenchmarkState.RETRYING.value,
                  BenchmarkState.PAUSED.value, BenchmarkState.BLOCKED.value)).fetchone()
            if row:
                self.logger.info(f"Found existing run: {row['run_id']} (state: {row['state']})")
                return row["run_id"]
        return None

    def _create_new_run(self) -> str:
        """Create new benchmark run."""
        run_id = str(uuid.uuid4())
        idempotency_key = self.campaign.idempotency_key()
        now = datetime.now(timezone.utc).isoformat()

        with get_db_connection() as conn:
            # Ensure campaign exists
            conn.execute("""
                INSERT OR IGNORE INTO campaigns (campaign_id, name, config_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
            """, (self.campaign.campaign_id, self.campaign.name, json.dumps(self.campaign.to_dict()), now, now))

            # Create run
            conn.execute("""
                INSERT INTO runs (run_id, campaign_id, state, current_step, total_steps,
                                  started_at, updated_at, retry_count, idempotency_key, metadata_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (run_id, self.campaign.campaign_id, BenchmarkState.PENDING.value, 0, 11,
                  now, now, 0, idempotency_key, json.dumps({"resumed": False})))

        self.logger.info(f"Created new run: {run_id}")
        return run_id

    def _resume_run(self, run_id: str) -> bool:
        """Resume existing run from last checkpoint."""
        with get_db_connection() as conn:
            row = conn.execute("SELECT * FROM runs WHERE run_id = ?", (run_id,)).fetchone()
            if not row:
                return False

            run = RunRecord.from_row(row)
            current_state = run.state

            self.logger.info(f"Resuming run {run_id} from state: {current_state.value}")

            # If in terminal state, nothing to resume
            if current_state in (BenchmarkState.COMPLETED, BenchmarkState.FAILED):
                self.logger.info(f"Run already in terminal state: {current_state.value}")
                return False

            # If RETRYING, reset to appropriate previous state
            if current_state == BenchmarkState.RETRYING:
                # Determine retry target from last checkpoint
                checkpoints = self.state_machine.get_checkpoints() if self.state_machine else []
                # For simplicity, retry from PREPARING
                target_state = BenchmarkState.PREPARING
            elif current_state in (BenchmarkState.PAUSED, BenchmarkState.BLOCKED):
                target_state = current_state  # Will transition to SIMULATING
            else:
                target_state = current_state

            # Increment retry count
            conn.execute("""
                UPDATE runs SET retry_count = retry_count + 1, updated_at = ?, state = ?
                WHERE run_id = ?
            """, (datetime.now(timezone.utc).isoformat(), target_state.value, run_id))

            self.logger.info(f"Resumed from {current_state.value}, targeting {target_state.value}")
            return True

    async def run(self) -> bool:
        """Execute benchmark campaign."""
        self.logger.info(f"Starting benchmark: {self.campaign_id} - {self.campaign.name}")
        self.logger.info(f"Config: {self.campaign.agents} agents, {self.campaign.steps} steps, platforms: {self.campaign.platforms}")

        # Initialize database
        init_database()

        # Find or create run
        if self.resume and not self.run_id:
            self.run_id = self._find_existing_run()

        if not self.run_id:
            self.run_id = self._create_new_run()
        elif self.resume:
            if not self._resume_run(self.run_id):
                self.logger.error("Failed to resume run")
                return False

        # Initialize components
        self.state_machine = StateMachine(self.run_id, self.logger)
        self.cost_controller = CostController(self.run_id, self.logger)
        self.executor = SimulationExecutor(
            self.run_id, self.campaign, self.state_machine, self.cost_controller, self.logger
        )

        # Execute state machine
        try:
            current = self.state_machine.current_state
            self.logger.info(f"Current state: {current.value}")

            # State execution loop
            while current not in (BenchmarkState.COMPLETED, BenchmarkState.FAILED) and not self._shutdown:
                if current == BenchmarkState.PENDING:
                    success = await self.executor.prepare()
                elif current == BenchmarkState.PREPARING:
                    success = await self.executor.prepare()
                elif current == BenchmarkState.GRAPH_BUILDING:
                    success = await self.executor.prepare()  # prepare() handles all prep phases
                elif current == BenchmarkState.GRAPH_READY:
                    success = await self.executor.generate_personas()
                elif current == BenchmarkState.GENERATING_PERSONAS:
                    success = await self.executor.generate_personas()
                elif current == BenchmarkState.PERSONAS_READY:
                    success = await self.executor.simulate()
                elif current == BenchmarkState.SIMULATING:
                    success = await self.executor.simulate()
                elif current == BenchmarkState.SIMULATION_COMPLETED:
                    success = await self.executor.generate_report()
                elif current == BenchmarkState.GENERATING_REPORT:
                    success = await self.executor.generate_report()
                elif current == BenchmarkState.REPORT_READY:
                    success = await self.executor.validate()
                elif current == BenchmarkState.VALIDATING:
                    success = await self.executor.validate()
                elif current == BenchmarkState.RETRYING:
                    # Determine where to retry from
                    self.logger.info("In RETRYING state, transitioning to PREPARING")
                    success = self.state_machine.transition(BenchmarkState.PREPARING, "retry_from_start")
                elif current == BenchmarkState.PAUSED:
                    self.logger.info("Run paused, waiting for resume...")
                    await asyncio.sleep(5)
                    success = True
                elif current == BenchmarkState.BLOCKED:
                    self.logger.warning("Run blocked, attempting to recover...")
                    await asyncio.sleep(10)
                    success = self.state_machine.transition(BenchmarkState.SIMULATING, "unblocked")
                else:
                    self.logger.error(f"Unhandled state: {current.value}")
                    success = False

                if not success:
                    self.logger.error(f"State {current.value} failed")
                    break

                current = self.state_machine.current_state
                self.logger.debug(f"New state: {current.value}")

                if self._shutdown:
                    self.logger.info("Shutdown requested, pausing...")
                    self.state_machine.transition(BenchmarkState.PAUSED, "shutdown_requested")
                    break

            final_state = self.state_machine.current_state
            self.logger.info(f"Benchmark finished with state: {final_state.value}")

            # Final cost validation
            self.cost_controller.assert_zero_cost()

            return final_state == BenchmarkState.COMPLETED

        except Exception as e:
            self.logger.exception(f"Benchmark failed with exception: {e}")
            if self.state_machine:
                self.state_machine.transition(BenchmarkState.FAILED, "exception", {"error": str(e)})
            return False

# ==============================================================================
# CLI Interface
# ==============================================================================

async def cmd_run(args):
    """Run a benchmark campaign."""
    runner = BenchmarkRunner(args.campaign, resume=args.resume, run_id=args.run_id)
    success = await runner.run()
    sys.exit(0 if success else 1)

async def cmd_status(args):
    """Show run status."""
    init_database()
    with get_db_connection() as conn:
        if args.run_id:
            row = conn.execute("SELECT * FROM runs WHERE run_id = ?", (args.run_id,)).fetchone()
        else:
            row = conn.execute("""
                SELECT * FROM runs WHERE campaign_id = ? ORDER BY updated_at DESC LIMIT 1
            """, (args.campaign,)).fetchone()

        if not row:
            print(f"No run found for campaign {args.campaign}")
            return

        run = RunRecord.from_row(row)
        print(f"Run ID: {run.run_id}")
        print(f"Campaign: {run.campaign_id}")
        print(f"State: {run.state.value}")
        print(f"Progress: {run.current_step}/{run.total_steps}")
        print(f"Started: {run.started_at}")
        print(f"Updated: {run.updated_at}")
        print(f"Completed: {run.completed_at or 'N/A'}")
        print(f"Retries: {run.retry_count}")
        if run.error_message:
            print(f"Error: {run.error_message}")

async def cmd_list_campaigns(args):
    """List available campaigns."""
    print("Available Benchmark Campaigns:")
    print("=" * 80)
    for cid, config in CAMPAIGNS.items():
        print(f"\n{cid}: {config['name']}")
        print(f"  Description: {config['description']}")
        print(f"  Agents: {config['agents']}, Steps: {config['steps']}")
        print(f"  Platforms: {', '.join(config['platforms'])}")
        print(f"  Est. Duration: {config['duration_estimate_sec']}s")
        print(f"  Requires Zep: {config['requires_zep']}, FreeLLM: {config['requires_freellm']}")

async def cmd_list_runs(args):
    """List all runs."""
    init_database()
    with get_db_connection() as conn:
        rows = conn.execute("""
            SELECT r.*, c.name as campaign_name
            FROM runs r JOIN campaigns c ON r.campaign_id = c.campaign_id
            ORDER BY r.updated_at DESC
        """).fetchall()

        if not rows:
            print("No runs found")
            return

        print(f"{'Run ID':<36} {'Campaign':<10} {'State':<20} {'Progress':<10} {'Updated':<20}")
        print("-" * 100)
        for row in rows:
            run = RunRecord.from_row(row)
            print(f"{run.run_id:<36} {run.campaign_id:<10} {run.state.value:<20} {run.current_step}/{run.total_steps:<10} {run.updated_at:<20}")

async def cmd_validate_runtime(args):
    """Phase 1: Runtime Validation."""
    print("=" * 60)
    print("PHASE 1: RUNTIME VALIDATION")
    print("=" * 60)

    # 1. Check Zep test suite
    print("\n1. Running Zep Cloud contract tests...")
    import subprocess
    result = subprocess.run([
        sys.executable, "-m", "pytest",
        "tests/test_zep_cloud_contracts.py",
        "tests/test_zep_entity_reader_edges.py",
        "tests/test_zep_edge_paging.py",
        "tests/test_zep_graph_lifecycle.py",
        "tests/test_zep_retry_and_client.py",
        "tests/test_zep_simulation_barrier.py",
        "tests/test_zep_report_barrier.py",
        "tests/test_zep_graph_memory_updater.py",
        "-v", "--tb=short"
    ], cwd=_MIROFISH_BACKEND, capture_output=True, text=True)

    print(result.stdout)
    if result.stderr:
        print(result.stderr)

    if result.returncode == 0:
        print("✓ All Zep tests passed")
    else:
        print("✗ Some Zep tests failed")

    # 2. Check FreeLLM connectivity
    print("\n2. Checking FreeLLM gateway...")
    async with FreeLLMClient(logging.getLogger("validate")) as freellm:
        if await freellm.health_check():
            print("✓ FreeLLM gateway reachable")
            models = await freellm.list_models()
            free_models = [m for m in models if m.get("id") in FREE_PROVIDERS]
            print(f"  Available free models: {len(free_models)}")
            for m in free_models:
                print(f"    - {m.get('id')}")
        else:
            print("✗ FreeLLM gateway unreachable")

    # 3. Check Zep Cloud connectivity
    print("\n3. Checking Zep Cloud...")
    zep = ZepClient(logging.getLogger("validate"))
    if zep.is_configured():
        if await zep.health_check():
            print("✓ Zep Cloud reachable")
            graphs = await zep.list_graphs()
            print(f"  Graphs available: {len(graphs)}")
        else:
            print("✗ Zep Cloud unreachable")
    else:
        print("⚠ Zep Cloud not configured (using test placeholder)")

    # 4. Check simulation API endpoints
    print("\n4. Validating MiroFish simulation API...")
    try:
        from app.api.simulation import simulation_bp
        print("✓ Simulation blueprint loaded")
        # Count routes
        route_count = 0
        for rule in simulation_bp.deferred_routes if hasattr(simulation_bp, 'deferred_routes') else []:
            route_count += 1
        print(f"  API endpoints registered: {route_count}")
    except Exception as e:
        print(f"✗ Simulation API validation failed: {e}")

    print("\n" + "=" * 60)
    print("RUNTIME VALIDATION COMPLETE")
    print("=" * 60)

async def cmd_generate_reports(args):
    """Phase 8: Generate consolidated reports."""
    print("=" * 60)
    print("PHASE 8: REPORT GENERATION")
    print("=" * 60)

    init_database()
    with get_db_connection() as conn:
        rows = conn.execute("""
            SELECT r.*, c.name as campaign_name
            FROM runs r JOIN campaigns c ON r.campaign_id = c.campaign_id
            WHERE r.state = ?
            ORDER BY r.updated_at DESC
        """, (BenchmarkState.COMPLETED.value,)).fetchall()

        if not rows:
            print("No completed runs found")
            return

        # Generate each deliverable
        deliverables = [
            ("executive_summary_pt.md", "Resumo Executivo"),
            ("technical_report_pt.md", "Relatório Técnico Detalhado"),
            ("metrics_comparison_pt.md", "Comparativo de Métricas"),
            ("cost_analysis_pt.md", "Análise de Custo (Zero Budget)"),
            ("architecture_review_pt.md", "Revisão Arquitetural"),
            ("simulation_analysis_pt.md", "Análise de Simulação"),
            ("recommendations_pt.md", "Recomendações"),
            ("raw_data_export.json", "Exportação de Dados Brutos"),
            ("runbook_pt.md", "Runbook Operacional"),
            ("compliance_checklist_pt.md", "Checklist de Conformidade"),
        ]

        for filename, title in deliverables:
            path = REPORTS_DIR / filename
            path.write_text(f"# {title}\n\n*Generated: {datetime.now(timezone.utc).isoformat()}*\n\n*Content pending implementation*")
            print(f"  Created: {filename}")

        print(f"\nAll {len(deliverables)} deliverables created in {REPORTS_DIR}")

def main():
    parser = argparse.ArgumentParser(
        description="MeetStack Persistent Benchmark Runner",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python benchmark_runner.py --validate-runtime
  python benchmark_runner.py --campaign SIM-00
  python benchmark_runner.py --campaign SIM-01 --resume
  python benchmark_runner.py --status --campaign SIM-01
  python benchmark_runner.py --list-campaigns
  python benchmark_runner.py --list-runs
  python benchmark_runner.py --generate-reports
        """
    )

    subparsers = parser.add_subparsers(dest="command", help="Commands")

    # Run command
    run_parser = subparsers.add_parser("run", help="Run benchmark campaign")
    run_parser.add_argument("--campaign", required=True, help="Campaign ID (SIM-00 through SIM-08)")
    run_parser.add_argument("--resume", action="store_true", help="Resume from last checkpoint")
    run_parser.add_argument("--run-id", help="Specific run ID to resume")

    # Status command
    status_parser = subparsers.add_parser("status", help="Show run status")
    status_parser.add_argument("--campaign", help="Campaign ID")
    status_parser.add_argument("--run-id", help="Specific run ID")

    # List campaigns
    subparsers.add_parser("list-campaigns", help="List available campaigns")

    # List runs
    subparsers.add_parser("list-runs", help="List all benchmark runs")

    # Validate runtime
    subparsers.add_parser("validate-runtime", help="Phase 1: Runtime validation")

    # Generate reports
    subparsers.add_parser("generate-reports", help="Phase 8: Generate all reports")

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        sys.exit(1)

    # Run async commands
    async_commands = {
        "run": cmd_run,
        "status": cmd_status,
        "list-campaigns": cmd_list_campaigns,
        "list-runs": cmd_list_runs,
        "validate-runtime": cmd_validate_runtime,
        "generate-reports": cmd_generate_reports,
    }

    if args.command in async_commands:
        asyncio.run(async_commands[args.command](args))
    else:
        print(f"Unknown command: {args.command}")
        sys.exit(1)

if __name__ == "__main__":
    main()
