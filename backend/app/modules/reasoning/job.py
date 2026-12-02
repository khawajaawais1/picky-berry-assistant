"""Daily run_reasoning job: read zone scores, run SPARQL rules, write alerts tables.

Postgres reads and writes use lazy SQLAlchemy imports so this module can be
imported without SQLAlchemy installed (the backend[job] extra is optional).

Scores come from `zone_scores_current` (model + trust-weighted picker reports),
the same table the `/zones/*` endpoints serve — an alert and a zone card must
never disagree. The reasoning service no longer recomputes `s_model` locally.

Typical call flow (APScheduler or HTTP trigger):
    rows  = _fetch_zone_rows(db_url)                 # zones + suitability + score
    alerts = alerts_from_rule(graph, rows, rule)     # SPARQL rule
    run_id = _write_run(db_url, result)              # alert_rules_log
    _write_alerts(db_url, run_id, alerts)            # alerts
"""
from __future__ import annotations

import datetime as dt
import logging
import time
from dataclasses import dataclass, field

from app.modules.reasoning.service import Alert

log = logging.getLogger(__name__)


@dataclass
class RunResult:
    rule_id: str
    rule_version: str
    zone_count: int
    alert_count: int
    status: str          # ok | failed
    duration_ms: int
    error: str | None = None
    run_id: str | None = None
    alerts: list[Alert] = field(default_factory=list)  # kept for push delivery


def _fetch_zone_rows(db_url: str) -> list[dict]:
    """Read zone × species rows (suitability + current score) from Postgres.

    The score, confidence and ripeness come from `zone_scores_current`, the picky-server
    daily job's output — model score fused with trust-weighted picker reports. Rows with
    `ripeness = 'off_season'` are skipped because the ontology only names unripe / ripening
    / ripe / past, and because an off-season zone is never a candidate for an alert.
    """
    from sqlalchemy import create_engine, text

    sql = text("""
        SELECT z.id::text                           AS zone_id,
               COALESCE(z.name, z.id::text)         AS zone_name,
               ST_Y(z.centroid::geometry)::real     AS lat,
               ST_X(z.centroid::geometry)::real     AS lon,
               zs.species,
               zs.suitability::float                AS suitability,
               c.score::int                         AS score,
               c.confidence                         AS confidence,
               c.ripeness                           AS ripeness
        FROM zones z
        JOIN zone_species zs        ON zs.zone_id = z.id
        JOIN zone_scores_current c  ON c.zone_id = z.id AND c.species = zs.species
        WHERE zs.suitability >= 0.30
          AND c.ripeness <> 'off_season'
        ORDER BY z.id, zs.species
    """)
    eng = create_engine(db_url, future=True)
    with eng.connect() as conn:
        return [dict(r) for r in conn.execute(sql).mappings()]


def _write_run(db_url: str, result: RunResult) -> str:
    """Insert one alert_rules_log row; returns its uuid as text."""
    from sqlalchemy import create_engine, text

    eng = create_engine(db_url, future=True)
    with eng.begin() as conn:
        run_id = conn.execute(text("""
            INSERT INTO alert_rules_log
              (rule_id, rule_version, zone_count, alert_count, status, error, duration_ms)
            VALUES (:rule_id, :rule_version, :zone_count, :alert_count, :status, :error, :duration_ms)
            RETURNING id::text
        """), {
            "rule_id": result.rule_id, "rule_version": result.rule_version,
            "zone_count": result.zone_count, "alert_count": result.alert_count,
            "status": result.status, "error": result.error, "duration_ms": result.duration_ms,
        }).scalar_one()
    return run_id


def _write_alerts(db_url: str, run_id: str, alerts: list[Alert]) -> None:
    """Insert alert rows linked to a alert_rules_log run.

    Uses SQLAlchemy executemany (one param dict per row) in batches so a 10k-row
    run finishes in seconds instead of hitting pooler timeouts.
    """
    if not alerts:
        return
    from sqlalchemy import create_engine, text

    sql = text("""
        INSERT INTO alerts
          (run_id, zone_id, species, rule_id, rule_version, score, confidence,
           ripeness, suitability, ecology_verified, sentence, place,
           zone_number, zone_iri, species_iri, name_en, name_fi)
        VALUES
          (:run_id, CAST(:zone_id AS uuid), :species, :rule_id, :rule_version, :score,
           :confidence, :ripeness, :suitability, :ecology_verified, :sentence,
           :place, :zone_number, :zone_iri, :species_iri, :name_en, :name_fi)
    """)

    params = [
        {
            "run_id": run_id, "zone_id": a.zone_id, "species": a.species,
            "rule_id": a.rule_id, "rule_version": a.rule_version,
            "score": a.score, "confidence": a.confidence, "ripeness": a.ripeness,
            "suitability": a.suitability, "ecology_verified": a.ecology_verified,
            "sentence": a.sentence, "place": a.place,
            "zone_number": a.zone_number, "zone_iri": a.zone_iri,
            "species_iri": a.species_iri, "name_en": a.name_en, "name_fi": a.name_fi,
        }
        for a in alerts
    ]

    BATCH = 500
    eng = create_engine(db_url, future=True)
    with eng.begin() as conn:
        for i in range(0, len(params), BATCH):
            conn.execute(sql, params[i:i + BATCH])
    log.info("wrote %d alert rows for run %s", len(params), run_id)


def make_alerts_source(db_url: str):
    """Return a callable the router uses for GET /api/v1/alerts (latest ok run per rule, no user filter)."""
    def _source() -> list[Alert]:
        from sqlalchemy import create_engine, text

        eng = create_engine(db_url, future=True)
        with eng.connect() as conn:
            # Only the latest successful run of each rule is current. Following the newest
            # row per zone and species instead kept a past-dated demo run alive for ever,
            # and a latest run that found nothing (off season) must give an empty list.
            rows = conn.execute(text("""
                SELECT
                    a.zone_id::text, a.species, a.rule_id, a.rule_version,
                    a.score::int, a.confidence, a.ripeness, a.suitability::float,
                    a.ecology_verified, a.sentence, a.place, a.zone_number,
                    a.zone_iri, a.species_iri, a.name_en, a.name_fi
                FROM alerts a
                JOIN (
                    SELECT DISTINCT ON (rule_id) id
                    FROM alert_rules_log
                    WHERE status = 'ok'
                    ORDER BY rule_id, run_at DESC
                ) latest ON a.run_id = latest.id
                ORDER BY a.score DESC
                LIMIT 500
            """)).mappings()
            return [
                Alert(
                    rule_id=r["rule_id"], rule_version=r["rule_version"],
                    zone_id=r["zone_id"], zone_iri=r["zone_iri"],
                    zone_number=r["zone_number"], place=r["place"],
                    species=r["species"], species_iri=r["species_iri"],
                    name_en=r["name_en"], name_fi=r["name_fi"],
                    score=int(r["score"]), confidence=r["confidence"],
                    suitability=float(r["suitability"]), ripeness=r["ripeness"],
                    ecology_verified=bool(r["ecology_verified"]),
                    sentence=r["sentence"],
                )
                for r in rows
            ]
    return _source


def run_one_rule(
    db_url: str,
    ontology_graph,
    rule,
    as_of: dt.date | None = None,
) -> RunResult:
    """Read current zone scores and run one SPARQL rule; write alert_rules_log + alerts.

    `as_of` is informational — it tags the run but no longer influences the score, since
    `zone_scores_current` already carries the latest fused score per zone × species.
    """
    from app.modules.reasoning.service import alerts_from_rule

    t0 = time.monotonic()
    try:
        zone_rows = _fetch_zone_rows(db_url)
        alerts = alerts_from_rule(ontology_graph, zone_rows, rule)

        duration_ms = int((time.monotonic() - t0) * 1000)
        result = RunResult(
            rule_id=rule.rule_id, rule_version=rule.version,
            zone_count=len({r["zone_id"] for r in zone_rows}),
            alert_count=len(alerts), status="ok", duration_ms=duration_ms,
            alerts=alerts,
        )
        run_id = _write_run(db_url, result)
        result.run_id = run_id
        _write_alerts(db_url, run_id, alerts)
        log.info("rule %s: %d alerts from %d zones in %d ms",
                 rule.rule_id, len(alerts), result.zone_count, duration_ms)
        return result

    except Exception as exc:
        duration_ms = int((time.monotonic() - t0) * 1000)
        log.exception("rule %s failed", getattr(rule, "rule_id", "?"))
        result = RunResult(
            rule_id=getattr(rule, "rule_id", "unknown"),
            rule_version=getattr(rule, "version", "unknown"),
            zone_count=0, alert_count=0, status="failed",
            duration_ms=duration_ms, error=str(exc),
        )
        try:
            _write_run(db_url, result)
        except Exception:
            log.exception("could not write failure row to alert_rules_log")
        return result


def run_reasoning(
    db_url: str,
    ontology_graph,
    rules: list,
    as_of: dt.date | None = None,
) -> list[RunResult]:
    """Run all rules; one RunResult per rule."""
    return [run_one_rule(db_url, ontology_graph, rule, as_of) for rule in rules]
