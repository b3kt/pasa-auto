# Deployment Guide

## Overview

Pasa Auto is a standalone application (no Kubernetes). It runs as a Quarkus process serving the
Quasar frontend through Quinoa.

| Mode | Description |
|------|-------------|
| **Web App** | Quarkus serves the Quasar PWA via Quinoa |
| **Desktop** | The same web app installed as a PWA (Chrome/Edge "Install app") |
| **Electron Desktop** (deprecated) | Legacy wrapper around the native binary; kept for existing installs only |

---

## Prerequisites

| Requirement | Minimum | Recommended |
|-------------|---------|-------------|
| CPU | 2 cores | 4 cores |
| Memory | 2 GB RAM | 4 GB RAM |
| Storage | 10 GB | 20 GB |
| PostgreSQL | 15 | 15+ |

---

## Environment Configuration

Copy and configure environment variables:

```bash
cp .env.example .env
```

### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DB_URL` | PostgreSQL JDBC URL | `jdbc:postgresql://db:5432/pasa_auto` |
| `DB_USERNAME` | Database user | `pasa_user` |
| `DB_PASSWORD` | Database password | `(secure)` |
| `JWT_PRIVATE_KEY` | Path to RSA private key | `/app/keys/private.pem` |
| `JWT_PUBLIC_KEY` | Path to RSA public key | `/app/keys/public.pem` |
| `JWT_ISSUER` | Token issuer URL | `https://your-domain.com` |

### Optional Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `HTTP_PORT` | 8080 | HTTP port |
| `HTTPS_PORT` | 8443 | HTTPS port (used with `QUARKUS_PROFILE=tls`) |
| `HTTP_HOST` | 127.0.0.1 | Bind address. Set `0.0.0.0` for containers or direct external TLS; see [SSL/TLS](#ssltls) |
| `QUARKUS_PROFILE` | (unset) | Set to `tls` as a real environment variable or `-Dquarkus.profile=tls` to enable the built-in TLS listener; see [SSL/TLS](#ssltls) |
| `ALLOW_PLAINTEXT_HTTP` | false | Explicitly allow cleartext HTTP on a non-loopback address; see [SSL/TLS](#ssltls) |
| `JWT_EXPIRATION_MINUTES` | 30 | Access token lifetime |
| `JWT_REFRESH_EXPIRATION_DAYS` | 7 | Refresh token lifetime (sliding) |
| `PROXY_ADDRESS_FORWARDING` | false | Trust `X-Forwarded-*` headers; enable only behind a reverse proxy |
| `TRUSTED_PROXIES` | 127.0.0.1 | Proxy addresses whose forwarding headers are honored |
| `FLYWAY_MIGRATE_AT_START` | true | Apply pending migrations on startup; with `false`, an unmigrated database fails startup with "Schema validation: missing table" |
| `FLYWAY_VALIDATE_ON_MIGRATE` | true | Verify applied migrations match the shipped files |
| `LOGIN_MAX_FAILURES_PER_USER` | 5 | Failed logins before an account is locked |
| `LOGIN_MAX_FAILURES_PER_IP` | 20 | Failed logins before a client IP is locked |
| `LOGIN_LOCKOUT_MINUTES` | 15 | Lock duration, counted from the last failure |
| `NOPOL_LOOKUP_MAX_PLATES_PER_ACCOUNT` | 20 | Distinct plates one customer account may look up in the portal per window |
| `NOPOL_LOOKUP_MAX_PLATES_PER_IP` | 60 | Distinct plates one client IP may look up per window, across accounts |
| `NOPOL_LOOKUP_WINDOW_MINUTES` | 15 | Plate-lookup window; counters reset when it ends |
| `CUSTOMER_PORTAL_URL` | `${SERVER_URL}/app/` | Absolute portal URL used in emailed links (verification, password reset); must be what customers can open |
| `CUSTOMER_EMAIL_VERIFICATION_TOKEN_HOURS` | 48 | Lifetime of an email verification link |
| `CUSTOMER_PASSWORD_RESET_TOKEN_MINUTES` | 60 | Lifetime of a password reset link |
| `CUSTOMER_ACCOUNT_MAIL_COOLDOWN_SECONDS` | 60 | Minimum gap between two links of the same kind for one account |
| `CUSTOMER_ACCOUNT_MAIL_MAX_PER_HOUR` | 5 | Most links of the same kind one account is sent per hour |
| `MAIL_HOST` | localhost | SMTP server for customer emails; see [Outgoing Mail](#outgoing-mail) |
| `MAIL_PORT` | 587 | SMTP port |
| `MAIL_USERNAME` / `MAIL_PASSWORD` | none | SMTP credentials (set in the environment only) |
| `MAIL_FROM` | `PASA AUTO <no-reply@localhost>` | Sender address; use one your SMTP provider is allowed to send as |
| `MAIL_START_TLS` | REQUIRED | `DISABLED`, `OPTIONAL` or `REQUIRED` STARTTLS (port 587) |
| `MAIL_TLS` | false | Implicit TLS (port 465) |
| `MAIL_MOCK` | false (true in dev) | Log mails instead of sending them |
| `APP_LOG_LEVEL` | INFO | App log level |
| `LOG_PAYLOAD_ENABLED` | false | Log JSON request/response bodies at INFO; see [Payload Logging](#payload-logging) |
| `LOG_PAYLOAD_MAX_LENGTH` | 1000 | Characters kept per logged body; `0` logs the whole body |
| `LOG_PAYLOAD_EXCLUDED_PATHS` | none | Extra comma-separated path prefixes whose bodies are never logged |
| `DB_MAX_SIZE` | 10 | Max DB connections |
| `DB_MIN_SIZE` | 2 | Min DB connections |
| `SWAGGER_ENABLED` | false | Include Swagger UI (build-time; rebuild required) |
| `OPENAPI_ENABLED` | false | Include the OpenAPI schema (build-time; rebuild required) |
| `RBAC_ENABLED` | false | Enable RBAC module |
| `LOG_PATH` | `./app.log` | Log file path |
| `OTEL_SDK_DISABLED` | true | `false` exports traces, metrics and logs to Grafana Cloud; see [OpenTelemetry](#opentelemetry-grafana-cloud) |
| `QUARKUS_MANAGEMENT_HOST` | 127.0.0.1 | Bind address of the management interface (`/q/health`, `/q/metrics`); see [Management Interface](#management-interface) |
| `QUARKUS_MANAGEMENT_PORT` | 9000 | Port of the management interface |

---

## Deployment Options

### Option 1: Docker (Recommended)

#### 1. Build Image

```bash
# JVM mode
docker build -f src/main/docker/Dockerfile.jvm -t pasa-auto:latest .

# Native mode (faster startup, smaller image)
docker build -f src/main/docker/Dockerfile.native -t pasa-auto:native .
```

#### 2. Docker Compose

Create `docker-compose.yml`:

```yaml
services:
  app:
    image: pasa-auto:latest
    ports:
      - "8080:8080"
    env_file: .env
    environment:
      - DB_URL=jdbc:postgresql://postgres:5432/pasa_auto
      # This example publishes plaintext 8080 for simplicity. In production terminate TLS at a
      # reverse proxy, set PROXY_ADDRESS_FORWARDING=true, and remove ALLOW_PLAINTEXT_HTTP.
      - ALLOW_PLAINTEXT_HTTP=true
    volumes:
      - ./keys:/app/keys:ro
      - ./logs:/var/log/pasa-auto
    depends_on:
      postgres:
        condition: service_healthy
    restart: unless-stopped

  postgres:
    image: postgres:15-alpine
    environment:
      - POSTGRES_DB=pasa_auto
      - POSTGRES_USER=${DB_USERNAME}
      - POSTGRES_PASSWORD=${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    restart: unless-stopped
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USERNAME}"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
```

#### 3. Deploy

```bash
# Generate JWT keys
mkdir -p keys
openssl genpkey -algorithm RSA -out keys/private.pem -pkeyopt rsa_keygen_bits:2048
openssl rsa -pubout -in keys/private.pem -out keys/public.pem

# Set environment
export DB_USERNAME=pasa_user
export DB_PASSWORD=your_secure_password

# Deploy
docker compose up -d

# View logs
docker compose logs -f app
```

---

### Option 2: Traditional (Systemd)

#### 1. Build

```bash
# Native binary (recommended for production)
./mvnw clean package -Pnative -DskipTests

# Or JVM mode
./mvnw clean package -DskipTests
```

#### 2. Install

```bash
sudo useradd --system --no-create-home pasa-auto
sudo mkdir -p /opt/pasa-auto /var/log/pasa-auto
sudo cp target/*-runner /opt/pasa-auto/pasa-auto
sudo chown -R pasa-auto:pasa-auto /opt/pasa-auto /var/log/pasa-auto
```

#### 3. Systemd Service

Create `/etc/systemd/system/pasa-auto.service`:

```ini
[Unit]
Description=Pasa Auto Application
After=network.target postgresql.service

[Service]
Type=simple
User=pasa-auto
Group=pasa-auto
WorkingDirectory=/opt/pasa-auto
ExecStart=/opt/pasa-auto/pasa-auto
Restart=always
RestartSec=10
EnvironmentFile=/opt/pasa-auto/.env
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

#### 4. Enable and Start

```bash
sudo systemctl daemon-reload
sudo systemctl enable pasa-auto
sudo systemctl start pasa-auto
sudo systemctl status pasa-auto
```

---

### Option 3: Desktop (PWA)

The desktop client is the deployed web app installed as a Progressive Web App. There is no separate
installer: the server is still the only component to deploy, and the browser keeps the app shell
and hashed assets cached for offline launch.

1. Deploy the app over HTTPS. PWA installation requires a secure context; the only exception is
   `http://localhost`. See [SSL/TLS](#ssltls).
2. Open the staff app in Chrome or Edge and choose **Install app** in the address bar, or use
   **Install app** in the user menu (shown once the browser offers the install prompt).
3. The app opens in its own window. Updates arrive on the next launch/reload; the service worker
   never caches `/api/*` responses.

The customer portal at `/app/` is installable separately and keeps its own storage.

> **Electron is deprecated.** Existing Electron installs can stay until they are replaced, but new
> deployment should use the PWA. The Electron wrapper remains hardened while it ships (validated
> configuration, encrypted overrides, sandboxed windows) and its release build is still produced by
> `.github/workflows/quarkus-native-build.yml`.

---

## Database Setup

### Migrations

Flyway migrations run automatically on startup:

```
src/main/resources/db/migration/
├── V1__initial_schema.sql
├── V2__add_audit_trail.sql
├── ...
└── V13__latest_change.sql
```

To check migration status:
```bash
./mvnw flyway:info
```

### Manual Database Creation

```bash
sudo -u postgres psql

CREATE DATABASE pasa_auto;
CREATE USER pasa_user WITH PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE pasa_auto TO pasa_user;
\q
```

---

## Keys and Certificates

Keys are never packaged with the application. Keep them outside the source tree (for example
`/etc/pasa-auto/keys`, readable only by the service user) and point the environment variables at them:
`JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `CERT_FILE_PATH`, `KEY_FILE_PATH`. `JWT_PRIVATE_KEY` and
`JWT_PUBLIC_KEY` are required; the application refuses to start without them.

## Passwords

- Passwords are stored as bcrypt hashes only. Migration V18 hashes any plaintext passwords left from older
  versions with `pgcrypto` (a trusted extension on PostgreSQL 13+, so the database owner can create it) and
  requires those users to choose a new password at their next login.
- The seeded accounts (`admin`, `owner`, `karyawan`) have publicly known passwords (see `V2__initial_data.sql`).
  After a fresh install or upgrade, log in with each one immediately and change its password, or deactivate it.
- New employee logins get a random temporary password, shown once to the Admin/Owner who creates the employee.
- Repeated failed logins lock the account (5 failures) or the client IP (20 failures) for 15 minutes after the
  last failure. Counters are kept in memory: they reset on restart and are per instance. A locked-out user can
  simply wait; there is no manual unlock.
- Customer portal accounts with an email can reset a forgotten password through an emailed link
  (`#/forgot-password` in the portal), which also clears that account's login lockout. Accounts registered with
  a phone number only can't receive a link; staff help them (ADR-0014).

## Outgoing Mail

The customer portal emails verification and password reset links (ADR-0014) through SMTP. Point it at any
SMTP relay (your mail provider, Amazon SES, Mailgun, Brevo...):

```bash
MAIL_HOST=smtp.example.com
MAIL_PORT=587
MAIL_USERNAME=apikey
MAIL_PASSWORD=...                 # secret: environment only
MAIL_FROM="PASA AUTO <no-reply@example.com>"
CUSTOMER_PORTAL_URL=https://pasa.example.com/app/
```

- Mail is sent in the background after the request has committed. A wrong or unreachable SMTP server doesn't
  break registration or the reset form; it shows up as `Failed to send ... email` errors in the log.
- Without SMTP configured nothing is delivered, so customers can't reset their password themselves.
- `MAIL_FROM` should be on a domain with SPF/DKIM set up for the relay, or the links will land in spam.
- In dev mode mails are only logged (`MAIL_MOCK` defaults to true there); the log shows the full link.

## Reverse Proxy

The app binds to `127.0.0.1` by default, so a same-host proxy can reach it without exposing a plaintext
port. It uses the TCP peer address as the client IP (this is what the attendance clock-in IP allowlist
checks). If you put nginx/Caddy/a load balancer in front:

```bash
HTTP_HOST=127.0.0.1
PROXY_ADDRESS_FORWARDING=true
TRUSTED_PROXIES=10.0.0.5   # the proxy's address as seen by the app
```

The proxy must overwrite (not append to) `X-Forwarded-For`. Without `PROXY_ADDRESS_FORWARDING`, every
request appears to come from the proxy, so the IP allowlist would need the proxy's address. Enabling it
also tells `TransportSecurityValidator` that TLS is terminated upstream.

## SSL/TLS

The app refuses a production start on a non-loopback address unless one of these is true:

1. Built-in TLS is enabled (`QUARKUS_PROFILE=tls` plus certificate/key paths).
2. A trusted reverse proxy terminates TLS (`PROXY_ADDRESS_FORWARDING=true`).
3. The listener is bound to loopback (`HTTP_HOST=127.0.0.1`).
4. `ALLOW_PLAINTEXT_HTTP=true` is set explicitly.

The failure is intentional: without it, bearer tokens and refresh cookies can travel in clear text with
only a log warning. The `Strict-Transport-Security` header is sent on every response, but browsers
ignore it over plain HTTP.

### Built-in TLS (Let's Encrypt)

```bash
sudo apt install certbot
sudo certbot certonly --standalone -d your-domain.com
```

Set the certificate paths in `.env`:

```bash
CERT_FILE_PATH=/etc/letsencrypt/live/your-domain.com/fullchain.pem
KEY_FILE_PATH=/etc/letsencrypt/live/your-domain.com/privkey.pem
HTTP_HOST=0.0.0.0
```

Enable the profile as a real environment variable or system property. Do not rely on `.env` for
profile selection: the profile is chosen before configuration sources such as `.env` are applied.

```bash
# systemd
Environment=QUARKUS_PROFILE=tls

# or in a shell
export QUARKUS_PROFILE=tls
/opt/pasa-auto/pasa-auto
```

With the `tls` profile, `quarkus.http.insecure-requests` defaults to `redirect`, so a request to the
plain HTTP port is redirected to HTTPS instead of being served.

## Secrets

`.env` holds live credentials (database password, SMTP password, Grafana/Uptrace tokens). Treat it as a
secret file:

- `chmod 600 .env` and keep it outside backups that are world-readable.
- Prefer injecting these values from a secret manager at deploy time rather than shipping a file.
- Rotate any token that has been copied into a chat, ticket, or log. The application never logs
  `OTEL_EXPORTER_OTLP_HEADERS`, and the desktop manager no longer copies `.env` values into
  `config.json`; user-entered environment overrides are encrypted with the OS keychain when available
  and the config file is written `0600`.

---

## Monitoring

### Management Interface

Health and metrics endpoints are not on the main HTTP port. They are served by a separate management
interface that listens on `127.0.0.1:9000` by default (`QUARKUS_MANAGEMENT_HOST`,
`QUARKUS_MANAGEMENT_PORT`), so they never reach the public port. Requesting them on port 8080
returns **404**.

| Endpoint | Purpose |
|----------|---------|
| `http://127.0.0.1:9000/q/health` | Overall health status |
| `http://127.0.0.1:9000/health/live` | Liveness (no `/q` prefix) |
| `http://127.0.0.1:9000/health/ready` | Readiness: database connection and migration version (no `/q` prefix) |
| `http://127.0.0.1:9000/q/metrics` | Micrometer metrics in Prometheus format, for local inspection |

Metrics reach Grafana through the OTLP push described in
[OpenTelemetry](#opentelemetry-grafana-cloud), not by scraping. Nothing needs to reach port 9000
from outside, so keep the default `127.0.0.1` binding. `/q/metrics` comes from the Micrometer
registry, while the pushed metrics come from the OpenTelemetry instrumentation, so the two don't
match one to one.

In Docker, `127.0.0.1` is the container's own loopback. A `healthcheck` that runs inside the
container works as-is; publishing `9000` in `ports:` does not, unless you set
`QUARKUS_MANAGEMENT_HOST=0.0.0.0`.

### Logging

Logs are written to:
- Console (stdout)
- File: `/var/log/pasa-auto/app.log` (configurable via `LOG_PATH`)

Log rotation: 10 MB max per file, 30 backups retained.

Every REST response with a 4xx/5xx status that came from an exception is logged with its stack trace,
the request and the client IP (`PUT /api/pazaauto/pelanggan/12 from 10.0.0.7 -> 400 Bad Request: ...`)
under the category `com.github.b3kt.rest.errors`: 4xx at WARN, 5xx at ERROR (with the `errorId` returned
to the client). Behind a reverse proxy the IP is the proxy's unless `PROXY_ADDRESS_FORWARDING=true` and the
proxy is listed in `TRUSTED_PROXIES`.
Failed logins are included, so expect one WARN per wrong password. To keep only server errors:

```properties
quarkus.log.category."com.github.b3kt.rest.errors".level=ERROR
```

### Payload Logging

Request and response bodies are not logged by default. To log them, for example while
troubleshooting, set this in `.env` (or the systemd `EnvironmentFile`) and restart:

```bash
LOG_PAYLOAD_ENABLED=true
LOG_PAYLOAD_MAX_LENGTH=4000          # 0 = whole body
LOG_PAYLOAD_EXCLUDED_PATHS=/api/upload,/api/pazaauto/laporan
```

The usual request and response lines (logger `com.github.b3kt.infrastructure.interceptor.LoggingInterceptor`,
tagged with the trace and span IDs) then end with the body:

```
INFO  [<traceId>,<spanId>] Req: PUT /api/pazaauto/pelanggan/12 | body: {"nama":"Budi",...}
INFO  [<traceId>,<spanId>] Res: PUT /api/pazaauto/pelanggan/12 | 200 | 12ms | body: {...}
```

With payload logging off the same lines are written without the `| body:` part.

- Only JSON bodies are logged. Request bodies are logged for `POST`, `PUT` and `PATCH`; a line with no
  body to show has no `| body:` part.
- Fields whose name contains `password`, `token`, `secret`, `authorization`, `credential` or `salt` are
  masked as `***`. `/api/auth/*` and `/api/customer/auth/*` bodies are never logged (`[omitted]`), whatever the settings say.
- Bodies still contain customer data (names, phone numbers, plates), and with `OTEL_SDK_DISABLED=false`
  they are exported to Grafana Loki too. Turn payload logging off again when you are done.
- This setting is independent of `APP_LOG_LEVEL`. Setting `APP_LOG_LEVEL=DEBUG` no longer logs bodies.

### OpenTelemetry (Grafana Cloud)

The `quarkus-opentelemetry` extension sends traces, metrics and logs over OTLP straight to the
Grafana Cloud OTLP gateway. No collector or Java agent is involved, and this works in the native
image. (The Grafana `-javaagent` cannot: a native binary has no JVM to attach an agent to.)

What gets sent:

- **Traces**: every REST request, outgoing REST client calls, and each SQL statement (JDBC spans)
- **Metrics**: HTTP server and JVM/runtime metrics, exported every 60 s (cumulative)
- **Logs**: application log records, linked to the active trace and span

Signals, exporter, sampler type and JDBC tracing are fixed at **build** time in
`application.properties`, so every build, the CI native binaries included, contains the exporter.
Whether anything is sent is decided at **runtime**. Telemetry is **off** unless `OTEL_SDK_DISABLED=false`
is set, so dev, tests and legacy Electron desktop installs send nothing by default. No token is part of the build.

#### Setup

1. In the Grafana Cloud portal, open your stack, then **OpenTelemetry → Configure**. Note the
   **OTLP endpoint** and **Instance ID**, and generate a token. The token needs the
   `metrics:write`, `logs:write` and `traces:write` scopes.
2. Build the Basic-auth value from `instanceId:token`:

   ```bash
   printf '%s:%s' "<instance-id>" "<token>" | base64 -w0
   ```

   On Windows (PowerShell):

   ```powershell
   [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("<instance-id>:<token>"))
   ```

3. Set these variables in `.env`, the systemd `EnvironmentFile`, or the Docker `env_file`:

   ```bash
   OTEL_SDK_DISABLED=false
   OTEL_EXPORTER_OTLP_ENDPOINT=https://otlp-gateway-prod-<region>.grafana.net/otlp
   OTEL_EXPORTER_OTLP_HEADERS="authorization=Basic <base64 from step 2>"
   DEPLOYMENT_ENVIRONMENT=production
   ```

   Use a **real space** after `Basic`. The env-var snippet in the Grafana UI writes `Basic%20...`,
   which Quarkus sends unchanged, so Grafana rejects it with 401. Don't append `/v1/traces` to the
   endpoint: the exporter adds `/v1/traces`, `/v1/metrics` and `/v1/logs` itself.

4. Restart the app. Traces appear under **Explore → Tempo**, metrics under **Mimir/Prometheus**, and
   logs under **Loki**. Look for `service_name="pasa-auto"`. The service also shows up in
   **Application Observability**.

| Variable | Default | Description |
|----------|---------|-------------|
| `OTEL_SDK_DISABLED` | `true` | `false` turns telemetry export on |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://localhost:4318` | OTLP gateway base URL (`http/protobuf`) |
| `OTEL_EXPORTER_OTLP_HEADERS` | none | `authorization=Basic <base64(instanceId:token)>` |
| `OTEL_SERVICE_NAME` | `pasa-auto` | `service.name` resource attribute |
| `DEPLOYMENT_ENVIRONMENT` | `production` | `deployment.environment` resource attribute |
| `OTEL_TRACES_SAMPLER_ARG` | `1.0` | Fraction of new traces kept (e.g. `0.25`); traces continued from a caller follow its decision |
| `APP_VERSION` | project version | `service.version` resource attribute |

**Legacy Electron desktop:** telemetry stays off. To turn it on for one install, add the variables
above in the Electron configuration manager (environment variables). Never ship the token in the installer
or in a packaged `.env`: anyone with the installer could extract it and write data into your stack.

**CI smoke test:** the `native-linux` job in `.github/workflows/quarkus-native-build.yml` starts the
freshly built binary against a throwaway Postgres, exports for about 15 s to Grafana Cloud
(`deployment.environment=ci`), and fails if any export fails. It runs only when these repository
secrets are set. Otherwise it's skipped with a notice:

| Secret | Value |
|--------|-------|
| `GRAFANA_OTLP_ENDPOINT` | `https://otlp-gateway-prod-<region>.grafana.net/otlp` |
| `GRAFANA_INSTANCE_ID` | Stack instance ID from the OpenTelemetry tile |
| `GRAFANA_OTLP_TOKEN` | Access-policy token with `metrics:write`, `logs:write`, `traces:write` |

The secrets reach only the running binary in that step, never the build, so no artifact contains them.

**Troubleshooting:** export failures are logged under the `io.quarkus.opentelemetry` and
`io.opentelemetry` categories. A 401 means the header is wrong (check for `%20` and the instance ID).
A 404 usually means the endpoint is missing `/otlp` or has an extra `/v1/...`. To see what the app is
measuring without Grafana, run `curl http://127.0.0.1:9000/q/metrics` on the host.

---

## Backup

### Database

```bash
# Backup
pg_dump -h localhost -U pasa_user pasa_auto > backup_$(date +%Y%m%d).sql

# Restore
psql -h localhost -U pasa_user pasa_auto < backup_20260101.sql
```

### Automated Backup Script

```bash
#!/bin/bash
BACKUP_DIR="/backup/pasa-auto"
mkdir -p $BACKUP_DIR
pg_dump -h localhost -U pasa_user pasa_auto | gzip > $BACKUP_DIR/backup_$(date +%Y%m%d_%H%M%S).sql.gz
find $BACKUP_DIR -name "backup_*.sql.gz" -mtime +7 -delete
```

---

## Troubleshooting

### Application Won't Start

```bash
# Check logs
journalctl -u pasa-auto -f
# or
docker compose logs app

# Verify environment
docker compose exec app env | grep -E "DB_|JWT_"

# Test DB connection
docker compose exec postgres pg_isready
```

### Database Issues

```bash
# Check PostgreSQL
sudo systemctl status postgresql

# Test connection
psql -h localhost -U pasa_user -d pasa_auto -c "SELECT 1;"
```

### Memory Issues

```bash
# Check usage
free -h
docker stats

# JVM heap (if using JVM mode)
java -Xms512m -Xmx1g -jar quarkus-run.jar
```

---

## Rollback

### Docker

```bash
docker compose down
docker tag pasa-auto:previous pasa-auto:latest
docker compose up -d
```

### Systemd

```bash
sudo systemctl stop pasa-auto
sudo cp /opt/pasa-auto/pasa-auto.backup /opt/pasa-auto/pasa-auto
sudo systemctl start pasa-auto
```

### Database

```bash
# Check migration history
./mvnw flyway:info

# Restore from backup if needed
psql -h localhost -U pasa_user pasa_auto < backup.sql
```
