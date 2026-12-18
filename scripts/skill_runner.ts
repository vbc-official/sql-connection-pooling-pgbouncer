import fs from "node:fs";
import path from "node:path";

export interface SkillInputSpec {
  field: string;
  detail: string;
}

export interface WorkflowStepSpec {
  stepTitle: string;
  actions: string[];
}

export interface SkillSpecification {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  language: string;
  inputsRequired: SkillInputSpec[];
  workflowSteps: WorkflowStepSpec[];
  rules: string[];
  pitfalls: string[];
  checklist: string[];
}

export interface ValidationSummary {
  slug: string;
  ready: boolean;
  readinessPercent: number;
  presentFields: string[];
  missingFields: string[];
}

export const SKILL_SPEC: SkillSpecification = {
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
};

export function createInputTemplate(): Record<string, string> {
  const template: Record<string, string> = {};
  for (const item of SKILL_SPEC.inputsRequired) {
    template[item.field] = "";
  }
  return template;
}

export function validateSkillInput(payload: Record<string, unknown>): ValidationSummary {
  const presentFields: string[] = [];
  const missingFields: string[] = [];
  for (const item of SKILL_SPEC.inputsRequired) {
    const raw = payload[item.field];
    const hasValue = raw !== undefined && raw !== null && String(raw).trim().length > 0;
    if (hasValue) presentFields.push(item.field);
    else missingFields.push(item.field);
  }
  const total = SKILL_SPEC.inputsRequired.length;
  const readinessPercent = total > 0 ? Math.round((presentFields.length / total) * 1000) / 10 : 100;
  return { slug: SKILL_SPEC.slug, ready: missingFields.length === 0, readinessPercent, presentFields, missingFields };
}

export function buildDetailedAuditReport(payload: Record<string, unknown>): string {
  const summary = validateSkillInput(payload);
  const lines: string[] = [
    `# Audit Report: [${SKILL_SPEC.id}] ${SKILL_SPEC.title}`,
    `- Ready: ${summary.ready}`,
    `- Readiness: ${summary.readinessPercent}%`,
    `- Missing: ${summary.missingFields.join(", ") || "None"}`,
    "",
    "## Workflow Steps",
  ];
  SKILL_SPEC.workflowSteps.forEach((step, idx) => {
    lines.push(`${idx + 1}. **${step.stepTitle}**`);
    step.actions.forEach((a) => lines.push(`   - ${a}`));
  });
  lines.push("", "## Guardrails");
  SKILL_SPEC.rules.forEach((r) => lines.push(`- ${r}`));
  return lines.join("\n");
}

function runCli(): void {
  const args = process.argv.slice(2);
  if (args.includes("--checklist")) {
    console.log(SKILL_SPEC.checklist.map((item, idx) => `${idx + 1}. [ ] ${item}`).join("\n"));
    return;
  }
  const tplIdx = args.indexOf("--template");
  if (tplIdx !== -1 && args[tplIdx + 1]) {
    const outPath = path.resolve(args[tplIdx + 1]);
    fs.writeFileSync(outPath, JSON.stringify(createInputTemplate(), null, 2) + "\n", "utf8");
    console.log("Wrote template:", outPath);
    return;
  }
  const valIdx = args.indexOf("--validate");
  if (valIdx !== -1 && args[valIdx + 1]) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(args[valIdx + 1]), "utf8")) as Record<string, unknown>;
    const result = validateSkillInput(parsed);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ready) process.exitCode = 2;
    return;
  }
  console.log(JSON.stringify({
    id: SKILL_SPEC.id,
    slug: SKILL_SPEC.slug,
    title: SKILL_SPEC.title,
    category: SKILL_SPEC.category,
    inputs: SKILL_SPEC.inputsRequired.map((x) => x.field),
  }, null, 2));
}

if (process.argv[1] && process.argv[1].endsWith("skill_runner.ts")) {
  runCli();
}
