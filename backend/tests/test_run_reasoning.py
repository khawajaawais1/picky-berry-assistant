"""Unit tests for the run_reasoning job (Layer 4).

All Postgres calls are mocked: the CI backend job runs with no DATABASE_URL,
so every test must work offline. Scores now come from zone_scores_current
(the fused model + picker-reports score), not from a locally held ZoneGrid.
"""
from __future__ import annotations

import datetime as dt
from unittest.mock import MagicMock, patch


class TestRunOneRule:
    def _make_rule(self, rule_id="ripe_nearby", version="1.0.0"):
        rule = MagicMock()
        rule.rule_id = rule_id
        rule.version = version
        return rule

    @patch("app.modules.reasoning.job._fetch_zone_rows", return_value=[])
    @patch("app.modules.reasoning.job._write_run", return_value="run-uuid-001")
    @patch("app.modules.reasoning.job._write_alerts")
    @patch("app.modules.reasoning.service.alerts_from_rule", return_value=[])
    def test_ok_path_returns_run_result(self, _mock_alerts, mock_write_alerts, mock_write_run, mock_fetch):
        from app.modules.reasoning.job import run_one_rule

        result = run_one_rule(
            db_url="postgresql://test",
            ontology_graph=MagicMock(),
            rule=self._make_rule(),
            as_of=dt.date(2026, 8, 1),
        )

        assert result.status == "ok"
        assert result.rule_id == "ripe_nearby"
        assert result.rule_version == "1.0.0"
        assert result.run_id == "run-uuid-001"
        assert result.alert_count == 0
        mock_write_run.assert_called_once()
        mock_write_alerts.assert_called_once_with("postgresql://test", "run-uuid-001", [])

    @patch("app.modules.reasoning.job._fetch_zone_rows", side_effect=RuntimeError("db down"))
    @patch("app.modules.reasoning.job._write_run", return_value="run-uuid-002")
    def test_db_error_returns_failed_result(self, mock_write_run, _mock_fetch):
        from app.modules.reasoning.job import run_one_rule

        result = run_one_rule(
            db_url="postgresql://test",
            ontology_graph=MagicMock(),
            rule=self._make_rule(),
            as_of=dt.date(2026, 8, 1),
        )

        assert result.status == "failed"
        assert "db down" in (result.error or "")
        mock_write_run.assert_called_once()
        written = mock_write_run.call_args[0][1]
        assert written.status == "failed"

    @patch("app.modules.reasoning.job._fetch_zone_rows", return_value=[])
    @patch("app.modules.reasoning.job._write_run", return_value="run-uuid-003")
    @patch("app.modules.reasoning.job._write_alerts")
    @patch("app.modules.reasoning.service.alerts_from_rule", return_value=[])
    def test_duration_ms_is_non_negative(self, _m_a, _m_wa, _m_wr, _m_f):
        from app.modules.reasoning.job import run_one_rule

        result = run_one_rule(
            db_url="postgresql://test",
            ontology_graph=MagicMock(),
            rule=self._make_rule(),
            as_of=dt.date(2026, 8, 1),
        )
        assert result.duration_ms >= 0

    def test_zone_count_comes_from_fetched_rows(self):
        """`zone_count` reflects the rows we read from zone_scores_current, not a recomputation."""
        from app.modules.reasoning.job import run_one_rule

        rows = [
            {"zone_id": "z1", "zone_name": "Z1", "lat": 62.0, "lon": 25.0,
             "species": "bilberry", "suitability": 0.8, "score": 82,
             "confidence": "medium", "ripeness": "ripe"},
            {"zone_id": "z1", "zone_name": "Z1", "lat": 62.0, "lon": 25.0,
             "species": "lingonberry", "suitability": 0.6, "score": 65,
             "confidence": "medium", "ripeness": "ripening"},
            {"zone_id": "z2", "zone_name": "Z2", "lat": 62.1, "lon": 25.1,
             "species": "bilberry", "suitability": 0.7, "score": 70,
             "confidence": "medium", "ripeness": "ripe"},
        ]
        with patch("app.modules.reasoning.job._fetch_zone_rows", return_value=rows), \
             patch("app.modules.reasoning.job._write_run", return_value="r"), \
             patch("app.modules.reasoning.job._write_alerts"), \
             patch("app.modules.reasoning.service.alerts_from_rule", return_value=[]):
            result = run_one_rule(
                db_url="postgresql://test",
                ontology_graph=MagicMock(),
                rule=self._make_rule(),
                as_of=dt.date(2026, 8, 1),
            )
        assert result.zone_count == 2


class TestRunReasoning:
    @patch("app.modules.reasoning.job._fetch_zone_rows", return_value=[])
    @patch("app.modules.reasoning.job._write_run", return_value="run-uuid-multi")
    @patch("app.modules.reasoning.job._write_alerts")
    @patch("app.modules.reasoning.service.alerts_from_rule", return_value=[])
    def test_one_result_per_rule(self, _ma, _mwa, _mwr, _mf):
        from app.modules.reasoning.job import run_reasoning

        rules = [MagicMock(rule_id=f"rule_{i}", version="1") for i in range(3)]
        for r in rules:
            r.rule_id = f"rule_{rules.index(r)}"
            r.version = "1"

        results = run_reasoning("postgresql://test", MagicMock(), rules, as_of=dt.date(2026, 8, 1))
        assert len(results) == 3
        assert all(r.status == "ok" for r in results)
