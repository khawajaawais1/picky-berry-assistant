"""The alerts the app reads are the latest successful run of each rule, not the newest row per zone.

A demo run for a past date (`as_of=2026-08-15`) left rows that kept winning "newest per
zone and species" after the daily job began writing nothing for the off season, so the app
showed "Ripe now" in late November. The source must follow the latest run, and a latest run
with no alerts must give an empty list.
"""

from __future__ import annotations

import sys
import types
from contextlib import contextmanager
from unittest.mock import patch

from app.modules.reasoning.job import make_alerts_source


class _Result:
    def __init__(self, rows: list[dict]):
        self._rows = rows

    def mappings(self) -> list[dict]:
        return self._rows


class _Conn:
    def __init__(self, rows: list[dict], seen: list[str]):
        self._rows, self._seen = rows, seen

    def execute(self, statement, *_args, **_kwargs) -> _Result:
        self._seen.append(str(statement))
        return _Result(self._rows)


class _Engine:
    def __init__(self, rows: list[dict], seen: list[str]):
        self._rows, self._seen = rows, seen

    @contextmanager
    def connect(self):
        yield _Conn(self._rows, self._seen)


def _row(**over) -> dict:
    row = {
        "zone_id": "000f7e42-40f0-5113-ae21-da9d6f68b362",
        "species": "bilberry",
        "rule_id": "ripe_nearby",
        "rule_version": "1.0.0",
        "score": 70,
        "confidence": "medium",
        "ripeness": "ripe",
        "suitability": 0.8,
        "ecology_verified": False,
        "sentence": "Ripe bilberry in zone Ukonvuori 4 — yield score 70, medium confidence.",
        "place": None,
        "zone_number": "Ukonvuori 4",
        "zone_iri": "https://picky.example/zone/1",
        "species_iri": "https://picky.example/onto#Bilberry",
        "name_en": "bilberry",
        "name_fi": "mustikka",
    }
    row.update(over)
    return row


def _read(rows: list[dict]) -> tuple[list, str]:
    # The `job` extra (sqlalchemy) is not installed in the unit-test environment, so the
    # source gets a stand-in module: only the SQL it sends and the rows it maps are under test.
    seen: list[str] = []
    fake = types.ModuleType("sqlalchemy")
    fake.create_engine = lambda *_a, **_k: _Engine(rows, seen)  # type: ignore[attr-defined]
    fake.text = lambda sql: sql  # type: ignore[attr-defined]
    with patch.dict(sys.modules, {"sqlalchemy": fake}):
        alerts = make_alerts_source("postgresql://test")()
    return alerts, " ".join(" ".join(seen).split())


def test_reads_only_the_latest_successful_run_of_each_rule() -> None:
    _, sql = _read([_row()])

    assert "alert_rules_log" in sql
    assert "status = 'ok'" in sql
    assert "DISTINCT ON (rule_id)" in sql
    assert "run_at DESC" in sql
    assert "a.run_id" in sql, "alerts must be joined to the chosen run, not picked per zone"


def test_the_newest_row_per_zone_no_longer_decides_what_is_served() -> None:
    _, sql = _read([_row()])

    assert "DISTINCT ON (zone_id, species)" not in sql


def test_serves_best_score_first() -> None:
    _, sql = _read([_row()])

    assert "ORDER BY a.score DESC" in sql


def test_gives_an_empty_list_when_the_latest_run_found_no_alerts() -> None:
    alerts, _ = _read([])

    assert alerts == []
