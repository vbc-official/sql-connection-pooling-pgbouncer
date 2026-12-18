#!/usr/bin/env python3
"""Python runner and input validator for sql-connection-pooling-pgbouncer."""

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, List

SKILL_SPEC: Dict[str, Any] = json.loads(r"""{
  "id": "057",
  "slug": "sql-connection-pooling-pgbouncer",
  "title": "Database Connection Pooling Sizing and PgBouncer Configuration",
  "description": "Sizes application and PgBouncer connection pools to prevent connection exhaustion, context-switching storms, and prepared-statement errors in PostgreSQL.",
  "category": "Database & SQL Engineering",
  "language": "en",
  "nd30Compliant": false,
  "inputsRequired": [
    {
      "field": "Database Hardware",
      "detail": "vCPU count, RAM, storage IOPS, and PostgreSQL max_connections."
    },
    {
      "field": "Application Topology",
      "detail": "Number of service replicas/pods, serverless concurrency, and ORM/driver stack."
    },
    {
      "field": "Workload Characteristics",
      "detail": "Average query duration, transaction duration, and presence of LISTEN/NOTIFY or advisory locks."
    },
    {
      "field": "PgBouncer Version",
      "detail": "PgBouncer version (1.21+ supports protocol-level prepared statements in transaction mode)."
    }
  ],
  "workflowSteps": [
    {
      "stepTitle": "Calculate Optimal PostgreSQL Server Pool Budget",
      "actions": [
        "Compute target active server connections using (CPU_cores * 2) + effective_spindle_count (typically 20-80 for modern NVMe servers).",
        "Reserve 10-15% of max_connections for superuser/monitoring/migration connections via reserved_connections."
      ]
    },
    {
      "stepTitle": "Select PgBouncer Pool Mode",
      "actions": [
        "Choose pool_mode = transaction for web APIs and serverless workloads that do not rely on session-scoped state.",
        "Route workloads requiring LISTEN/NOTIFY, temp tables, or session-level advisory locks to a dedicated session-mode pool or direct port."
      ]
    },
    {
      "stepTitle": "Configure PgBouncer Parameters and Prepared Statements",
      "actions": [
        "Set default_pool_size per (user, database) pair, max_client_conn (e.g., 1,000-5,000), and max_db_connections as a hard ceiling.",
        "On PgBouncer >= 1.21, set max_prepared_statements > 0 (e.g., 100-200) to support ORMs in transaction mode; on older versions, disable prepared statements in the driver."
      ]
    },
    {
      "stepTitle": "Set Timeouts and Connection Lifecycle Guards",
      "actions": [
        "Configure server_idle_timeout, query_wait_timeout (to fail fast rather than queue forever), and client_idle_timeout.",
        "Align application-side pool sizes so no single microservice can starve others."
      ]
    },
    {
      "stepTitle": "Monitor Pool Saturation via PgBouncer Admin Console",
      "actions": [
        "Query SHOW POOLS and SHOW STATS on the pgbouncer virtual database to track cl_waiting, maxwait, and sv_active.",
        "Alert when cl_waiting > 0 persistently or maxwait exceeds 50-100 ms."
      ]
    }
  ],
  "rules": [
    "Pool Sizing Formula: Optimal backend connections ~ (2 * vCPU) + 2 for NVMe OLTP; rarely exceed 100 active backends.",
    "Budget Invariant: sum(default_pool_size across all pools) + reserved_connections <= max_connections.",
    "Transaction Mode Rule: Never use SET (use SET LOCAL), temp tables, or session advisory locks in transaction-pooled connections."
  ],
  "pitfalls": [
    "Setting app pool_size = 50 across 40 Kubernetes pods (2,000 connections) directly against PostgreSQL, causing OOM or severe context-switching.",
    "Enabling PgBouncer transaction mode with an older driver/PgBouncer < 1.21 without disabling prepared statements, causing 'prepared statement already exists' errors.",
    "Running database migrations through transaction-mode PgBouncer without a direct session connection, breaking lock_timeout or session settings."
  ],
  "checklist": [
    "pgbouncer.ini configuration with pool_mode, sizing limits, and timeout guards.",
    "Connection budget spreadsheet mapping pods/workers -> PgBouncer -> PostgreSQL max_connections.",
    "Driver/ORM configuration snippet (prepared statements, SSL, connect_timeout).",
    "Monitoring queries and alert thresholds for SHOW POOLS (cl_waiting, maxwait)."
  ]
}""")


def build_template() -> Dict[str, str]:
    """Create starter JSON keyed by every required field."""
    return {item["field"]: "" for item in SKILL_SPEC["inputsRequired"]}


def validate_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate input JSON against required fields."""
    missing: List[str] = []
    present: List[str] = []
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        val = payload.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            missing.append(field)
        else:
            present.append(field)
    total = len(SKILL_SPEC["inputsRequired"])
    score = round((len(present) / total) * 100, 1) if total else 100.0
    return {
        "skill": SKILL_SPEC["slug"],
        "ready": len(missing) == 0,
        "readinessPercent": score,
        "presentFields": present,
        "missingFields": missing,
    }


def render_runbook(payload: Dict[str, Any]) -> str:
    """Render structured Markdown runbook from supplied inputs."""
    lines = [
        f"# Runbook: [{SKILL_SPEC['id']}] {SKILL_SPEC['title']}",
        f"- Category: {SKILL_SPEC['category']}",
        "",
        "## Provided Inputs",
    ]
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        lines.append(f"- **{field}**: {payload.get(field, '<missing>')}")
    lines.append("")
    lines.append("## Workflow Steps")
    for idx, step in enumerate(SKILL_SPEC["workflowSteps"], start=1):
        lines.append(f"{idx}. **{step['stepTitle']}**")
        for act in step["actions"]:
            lines.append(f"   - {act}")
    lines.append("")
    lines.append("## Checklist")
    for chk in SKILL_SPEC["checklist"]:
        lines.append(f"- [ ] {chk}")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=f"Runner for {SKILL_SPEC['slug']}")
    parser.add_argument("--info", action="store_true")
    parser.add_argument("--checklist", action="store_true")
    parser.add_argument("--template", metavar="FILE")
    parser.add_argument("--validate", metavar="FILE")
    parser.add_argument("--runbook", metavar="FILE")
    args = parser.parse_args()

    if args.template:
        out_path = Path(args.template)
        out_path.write_text(json.dumps(build_template(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Wrote starter input template to {out_path}")
        return 0
    if args.validate:
        data = json.loads(Path(args.validate).read_text(encoding="utf-8"))
        report = validate_payload(data)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["ready"] else 2
    if args.runbook:
        data = json.loads(Path(args.runbook).read_text(encoding="utf-8"))
        print(render_runbook(data))
        return 0
    if args.checklist:
        for idx, chk in enumerate(SKILL_SPEC["checklist"], start=1):
            print(f"{idx}. [ ] {chk}")
        return 0

    print(json.dumps({
        "id": SKILL_SPEC["id"],
        "slug": SKILL_SPEC["slug"],
        "title": SKILL_SPEC["title"],
        "category": SKILL_SPEC["category"],
        "requiredInputCount": len(SKILL_SPEC["inputsRequired"]),
        "workflowStepCount": len(SKILL_SPEC["workflowSteps"]),
    }, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
