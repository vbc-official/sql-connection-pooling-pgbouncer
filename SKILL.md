---
name: sql-connection-pooling-pgbouncer
description: >-
  Use when: PostgreSQL hits max_connections errors or suffers high CPU from hundreds of idle/active backend processes. Sizes application and PgBouncer connection pools to prevent connection exhaustion, context-switching storms, and prepared-statement errors in PostgreSQL. Produces: pgbouncer.ini configuration with pool_mode, sizing limits, and timeout guards. | Kích hoạt khi cần: Định cỡ Connection Pool và Cấu hình PgBouncer cho PostgreSQL - Tính toán kích thước connection pool cho ứng dụng và PgBouncer để ngăn cạn kiệt kết nối, bão chuyển ngữ cảnh và lỗi prepared-statement trên PostgreSQL..
---

# Database Connection Pooling Sizing and PgBouncer Configuration (Định cỡ Connection Pool và Cấu hình PgBouncer cho PostgreSQL)

> **Language Rule / Quy tắc ngôn ngữ:** Respond in the user's language (English or Vietnamese) or bilingually when requested.
> **Category / Danh mục:** Database & SQL Engineering | **Repository:** `vbc-official/sql-connection-pooling-pgbouncer`
> **VI Summary:** Tính toán kích thước connection pool cho ứng dụng và PgBouncer để ngăn cạn kiệt kết nối, bão chuyển ngữ cảnh và lỗi prepared-statement trên PostgreSQL.

## 1. When to Use / Khi nào kích hoạt
- PostgreSQL hits max_connections errors or suffers high CPU from hundreds of idle/active backend processes.
- Deploying serverless functions, microservices, or multi-pod Kubernetes apps against a single PostgreSQL instance.
- Configuring PgBouncer transaction pooling with Prisma, Drizzle, Go pgx, or SQLAlchemy.

## 2. Core Principles & Standards / Nguyên tắc & Tiêu chuẩn
- PostgreSQL forks one OS process per connection; throughput peaks at a small number of active backends (typically 2x-4x CPU cores + spindle/IO factor) and degrades beyond that.
- Use PgBouncer in transaction pooling mode for high-fan-out stateless services to multiplex thousands of client connections onto dozens of server connections.
- Keep pooling math explicit: sum of all app/service max pool sizes plus admin/migration headroom must remain strictly below PostgreSQL max_connections.

## 3. Required Inputs / Dữ liệu đầu vào
| Input Field | Requirement & Format |
| :--- | :--- |
| **Database Hardware** | vCPU count, RAM, storage IOPS, and PostgreSQL max_connections. |
| **Application Topology** | Number of service replicas/pods, serverless concurrency, and ORM/driver stack. |
| **Workload Characteristics** | Average query duration, transaction duration, and presence of LISTEN/NOTIFY or advisory locks. |
| **PgBouncer Version** | PgBouncer version (1.21+ supports protocol-level prepared statements in transaction mode). |

## 4. Step-by-Step Workflow / Quy trình thực hiện
### Step 1: Calculate Optimal PostgreSQL Server Pool Budget
  - Compute target active server connections using (CPU_cores * 2) + effective_spindle_count (typically 20-80 for modern NVMe servers).
  - Reserve 10-15% of max_connections for superuser/monitoring/migration connections via reserved_connections.

### Step 2: Select PgBouncer Pool Mode
  - Choose pool_mode = transaction for web APIs and serverless workloads that do not rely on session-scoped state.
  - Route workloads requiring LISTEN/NOTIFY, temp tables, or session-level advisory locks to a dedicated session-mode pool or direct port.

### Step 3: Configure PgBouncer Parameters and Prepared Statements
  - Set default_pool_size per (user, database) pair, max_client_conn (e.g., 1,000-5,000), and max_db_connections as a hard ceiling.
  - On PgBouncer >= 1.21, set max_prepared_statements > 0 (e.g., 100-200) to support ORMs in transaction mode; on older versions, disable prepared statements in the driver.

### Step 4: Set Timeouts and Connection Lifecycle Guards
  - Configure server_idle_timeout, query_wait_timeout (to fail fast rather than queue forever), and client_idle_timeout.
  - Align application-side pool sizes so no single microservice can starve others.

### Step 5: Monitor Pool Saturation via PgBouncer Admin Console
  - Query SHOW POOLS and SHOW STATS on the pgbouncer virtual database to track cl_waiting, maxwait, and sv_active.
  - Alert when cl_waiting > 0 persistently or maxwait exceeds 50-100 ms.

## 5. Rules, Formulas & Guardrails / Quy tắc kiểm soát
- Pool Sizing Formula: Optimal backend connections ~ (2 * vCPU) + 2 for NVMe OLTP; rarely exceed 100 active backends.
- Budget Invariant: sum(default_pool_size across all pools) + reserved_connections <= max_connections.
- Transaction Mode Rule: Never use SET (use SET LOCAL), temp tables, or session advisory locks in transaction-pooled connections.

## 6. Common Pitfalls & Verification Checklist / Lỗi thường gặp & Checklist nghiệm thu
### Common Pitfalls to Avoid
- [!] Setting app pool_size = 50 across 40 Kubernetes pods (2,000 connections) directly against PostgreSQL, causing OOM or severe context-switching.
- [!] Enabling PgBouncer transaction mode with an older driver/PgBouncer < 1.21 without disabling prepared statements, causing 'prepared statement already exists' errors.
- [!] Running database migrations through transaction-mode PgBouncer without a direct session connection, breaking lock_timeout or session settings.

### Verification Checklist
- [ ] pgbouncer.ini configuration with pool_mode, sizing limits, and timeout guards.
- [ ] Connection budget spreadsheet mapping pods/workers -> PgBouncer -> PostgreSQL max_connections.
- [ ] Driver/ORM configuration snippet (prepared statements, SSL, connect_timeout).
- [ ] Monitoring queries and alert thresholds for SHOW POOLS (cl_waiting, maxwait).
