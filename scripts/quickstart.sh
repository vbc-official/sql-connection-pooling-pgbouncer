#!/usr/bin/env bash
set -euo pipefail

SKILL_ID="057"
SKILL_SLUG="sql-connection-pooling-pgbouncer"
REPO_URL="https://github.com/vbc-official/sql-connection-pooling-pgbouncer.git"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

show_help() {
  cat <<EOF
Usage: bash scripts/quickstart.sh [--info | --inputs | --checklist | --template FILE | --validate FILE | --install DIR]
Skill: [${SKILL_ID}] ${SKILL_SLUG}
EOF
}

show_info() {
  printf 'Skill ID: %s\n' "${SKILL_ID}"
  printf 'Slug:     %s\n' "${SKILL_SLUG}"
  printf 'Repo:     %s\n' "${REPO_URL}"
}

show_inputs() {
  printf 'Required inputs for %s:\n' "${SKILL_SLUG}"
  printf '  - %s: %s\n' "Database Hardware" "vCPU count, RAM, storage IOPS, and PostgreSQL max_connections."
  printf '  - %s: %s\n' "Application Topology" "Number of service replicas/pods, serverless concurrency, and ORM/driver stack."
  printf '  - %s: %s\n' "Workload Characteristics" "Average query duration, transaction duration, and presence of LISTEN/NOTIFY or advisory locks."
  printf '  - %s: %s\n' "PgBouncer Version" "PgBouncer version (1.21+ supports protocol-level prepared statements in transaction mode)."
}

show_checklist() {
  printf 'Verification checklist for %s:\n' "${SKILL_SLUG}"
  printf '%s\n' "1. [ ] pgbouncer.ini configuration with pool_mode, sizing limits, and timeout guards."
  printf '%s\n' "2. [ ] Connection budget spreadsheet mapping pods/workers -> PgBouncer -> PostgreSQL max_connections."
  printf '%s\n' "3. [ ] Driver/ORM configuration snippet (prepared statements, SSL, connect_timeout)."
  printf '%s\n' "4. [ ] Monitoring queries and alert thresholds for SHOW POOLS (cl_waiting, maxwait)."
}

MODE="${1:---info}"
case "${MODE}" in
  --help|-h) show_help ;;
  --info) show_info ;;
  --inputs) show_inputs ;;
  --checklist) show_checklist ;;
  --template)
    OUT_FILE="${2:-input-template.json}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --template "${OUT_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --template "${OUT_FILE}"; fi
    ;;
  --validate)
    IN_FILE="${2:?Missing input JSON file path}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --validate "${IN_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --validate "${IN_FILE}"; fi
    ;;
  --install)
    TARGET_DIR="${2:-.agents/skills/${SKILL_SLUG}}"
    git clone "${REPO_URL}" "${TARGET_DIR}"
    ;;
  *)
    show_help
    exit 1
    ;;
esac
