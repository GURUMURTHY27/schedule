# Schedula — Production-Style Appointment Booking SaaS

Schedula is a modern, service-driven appointment scheduling SaaS built as a **modular monolith** with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Prisma ORM**, and **Aiven** managed data services:

- **Aiven PostgreSQL** — Primary source of truth (users, profiles, appointment types, availability rules/breaks/overrides, bookings, booking history, notification logs, and transactional outbox events).
- **Aiven Valkey** — Availability caching, short-lived atomic slot locks, API rate limiting, booking idempotency keys, and public profile caching.
- **Aiven Kafka** — Event-driven asynchronous communication (`appointment-created` and `appointment-cancelled` topics) consumed by an independent Node.js notification worker (`notification-service` consumer group).

---

## Architecture Diagram

```mermaid
flowchart LR
  Guest["Guest / Browser"] -->|HTTPS| NextApp["Next.js App Router & Route Handlers"]
  Host["Host / Browser"] -->|HTTPS + HTTP-only Cookie| NextApp

  subgraph Services["Modular Business Services (src/modules/)"]
    Auth["Auth & Users Service"]
    Appts["Appointment Types Service"]
    Avail["Availability Service"]
    Booking["Booking Service"]
  end

  NextApp --> Services

  Services -->|Prisma ORM + Advisory Locks| PG[("Aiven PostgreSQL")]
  Services -->|Cache, Slot Locks, Rate Limit, Idempotency| Valkey[("Aiven Valkey")]

  PG -->|Poll PENDING via FOR UPDATE SKIP LOCKED| Outbox["Outbox Publisher (workers/outbox-publisher.ts)"]
  Outbox -->|KafkaJS Producer| Kafka[["Aiven Kafka\n(appointment-created, appointment-cancelled)"]]
  Kafka -->|Consumer Group: notification-service| Worker["Notification Worker (workers/notification-worker.ts)"]
  Worker -->|Idempotent Log Update| PG
  Worker -->|SMTP or Dev Logger| Email["Guest Email Notification"]
```

---

## Project Structure

```text
schedula/
├── prisma/
│   ├── schema.prisma                # 10 normalized PostgreSQL tables
│   ├── migrations/0001_init/        # Initial SQL migration
│   └── seed.ts                      # Demo host (charan) + sample data
├── workers/
│   ├── outbox-publisher.ts          # Standalone outbox -> Kafka publisher
│   └── notification-worker.ts       # Standalone Kafka -> SMTP/log consumer
├── scripts/
│   └── test-core.ts                 # Unit tests for slot math, contracts, auth
├── src/
│   ├── app/                         # Next.js App Router pages & REST APIs
│   ├── components/                  # Responsive UI components
│   ├── config/env.ts                # Zod environment validation
│   ├── events/contracts/            # Framework-independent versioned event schemas
│   ├── infrastructure/              # Postgres, Valkey, and Kafka clients
│   ├── modules/                     # Auth, Users, Appointments, Availability, Bookings, Notifications
│   └── shared/                      # Errors, structured logger, timezone & validation helpers
├── .env.example
└── package.json
```

---

## Setup Instructions

### 1. Install Dependencies

```bash
cd schedula
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your Aiven PostgreSQL, Aiven Valkey, and Aiven Kafka credentials:

```bash
cp .env.example .env
```

Required variables:

- `DATABASE_URL` — Aiven PostgreSQL URI (`?sslmode=require`)
- `VALKEY_URL` — Aiven Valkey URI (`rediss://...`)
- `KAFKA_BROKERS` — Aiven Kafka `host:port`
- `KAFKA_USERNAME` & `KAFKA_PASSWORD` — SASL credentials (typically `avnadmin` + password, or use SSL client/CA cert if configured)
- `KAFKA_CLIENT_ID` — `schedula`
- `KAFKA_SSL` — `true`
- `SESSION_SECRET` — Random secret (at least 16 characters)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` — Optional; if omitted, the notification worker logs formatted notifications to stdout in development mode.

### 3. Run Database Migrations & Seed

```bash
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
```

Seeded demo host:
- **Email:** `charan@schedula.app`
- **Password:** `Password123!`
- **Public Booking Link:** `/book/charan`

### 4. Start the Application & Workers

Run each process in its own terminal (no Docker or microservices required):

```bash
# Terminal 1: Next.js web application
npm run dev

# Terminal 2: Transactional outbox publisher -> Aiven Kafka
npm run worker:outbox

# Terminal 3: Notification consumer worker (group: notification-service)
npm run worker:notifications
```

---

## API Documentation

All endpoints return `{ "success": true, "data": ... }` or `{ "success": false, "error": { "code", "message", "details" } }`.

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check for PostgreSQL, Valkey, Kafka, and SMTP |
| `POST` | `/api/auth/register` | Public | Register host account & set HTTP-only session cookie |
| `POST` | `/api/auth/login` | Public | Authenticate host & set HTTP-only session cookie |
| `POST` | `/api/auth/logout` | Public | Clear session cookie |
| `GET` | `/api/auth/me` | Host | Current authenticated host |
| `GET` / `PATCH` | `/api/profile` | Host | Get or update host profile & username |
| `GET` | `/api/dashboard` | Host | Appointment totals & recent booking activity |
| `GET` / `POST` | `/api/appointments` | Host | List or create appointment types |
| `GET` / `PATCH` / `DELETE` | `/api/appointments/[id]` | Host | Get, edit, toggle active, or delete appointment type |
| `GET` / `PUT` | `/api/availability` | Host | Get or update working hours, breaks, buffer, notice, window |
| `POST` | `/api/availability/unavailable-dates` | Host | Mark a specific date (`YYYY-MM-DD`) unavailable |
| `DELETE` | `/api/availability/unavailable-dates/[id]` | Host | Remove an unavailable date |
| `GET` | `/api/availability/slots` | Public | Calculate available slots (`username`, `appointmentTypeId`, `date`), cached in Valkey |
| `GET` | `/api/bookings` | Host | List host bookings (optional `?status=CONFIRMED`) |
| `POST` | `/api/bookings` | Public | Create booking (rate-limited, Valkey slot lock, idempotency key, PostgreSQL tx + outbox) |
| `GET` / `PATCH` | `/api/bookings/[id]` | Host | View booking history or `confirm` / `cancel` / `complete` / `reschedule` |

---

## Testing Instructions

### Automated Core Tests & Type/Build Verification

```bash
npm run test:core
npm run typecheck
npm run lint
npm run build
```

### End-to-End Verification Checklist (Tests 1–7)

1. **Authentication:** Visit `/register` to create a host, verify redirect to `/dashboard`, sign out, and sign back in at `/login`.
2. **Appointment Management:** On `/dashboard/appointments`, create a 30-minute appointment type and verify it appears on `/book/<username>`.
3. **Availability:** On `/dashboard/availability`, configure working hours, add a break (e.g., `13:00–14:00`), add an unavailable date, and verify `/api/availability/slots` excludes breaks and unavailable dates.
4. **Public Booking & PostgreSQL:** Visit `/book/<username>`, pick a type, date, and slot, submit guest details, and verify redirect to `/book/<username>/confirmed?bookingId=...` and persistence in `bookings`, `booking_history`, and `outbox_events`.
5. **Valkey Caching, Locking, Rate Limit & Idempotency:**
   - Call `GET /api/availability/slots` twice; the second response returns `"cached": true`.
   - Submit `POST /api/bookings` twice with the same `Idempotency-Key` header; only one booking is created.
   - Submit two concurrent `POST /api/bookings` requests for the same slot; one succeeds (`201`), the other receives `409 Conflict`.
6. **Kafka Outbox & Notification Worker:**
   - With `npm run worker:outbox` and `npm run worker:notifications` running, create a booking and cancel a booking from `/dashboard/bookings`.
   - Observe `outbox_events` transition from `PENDING` → `PUBLISHED`, Kafka delivery on `appointment-created` / `appointment-cancelled`, and `notification_logs` recorded as `SENT`.

---

## Workshop Demonstration Guide

1. **Show the Public Booking Experience:** Open `/book/charan` in a mobile or desktop browser, switch the guest timezone, and book a *Student Mentoring* slot.
2. **Inspect PostgreSQL Atomicity:** Show the newly created row in `bookings`, its audit entry in `booking_history`, and the queued event in `outbox_events`.
3. **Watch the Event Pipeline Live:** Keep terminals for `npm run worker:outbox` and `npm run worker:notifications` side by side—observe the outbox publisher forward the event to Aiven Kafka and the `notification-service` consumer group process the confirmation email/log idempotently.
4. **Host Management & Cancellation Event:** Sign in at `/login` (`charan@schedula.app` / `Password123!`), open `/dashboard/bookings`, cancel the booking with a reason, and watch the `appointment-cancelled` event flow through Kafka to the notification worker.
#   s c h e d u l e  
 