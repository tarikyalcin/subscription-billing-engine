# Scalable Digital Subscription & Billing Engine

A high-performance backend module for subscription and billing management. Built with an event-driven architecture using Apache Kafka to handle high-concurrency transactions at scale.

## Tech Stack

| Technology | Purpose |
|-----------|---------|
| **TypeScript** | Type-safe development |
| **NestJS** | Modular backend framework |
| **PostgreSQL** | Primary relational database |
| **Redis** | Caching & rate limiting |
| **Apache Kafka** | Event streaming & async processing |
| **TypeORM** | Database ORM |
| **Swagger/OpenAPI** | API documentation |
| **Docker** | Containerization |

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    REST API (NestJS)                         │
│  /api/v1/auth  /api/v1/users  /api/v1/plans                 │
│  /api/v1/subscriptions  /api/v1/billing                     │
└──────────────┬──────────────────────────────────────────────┘
               │
    ┌──────────▼──────────┐
    │   Business Logic    │
    │  ┌───────────────┐  │
    │  │ Subscriptions │  │
    │  │   Service     │  │
    │  └──────┬────────┘  │
    │  ┌──────▼────────┐  │
    │  │   Billing     │  │
    │  │   Service     │  │
    │  └──────┬────────┘  │
    └─────────┼───────────┘
              │  Kafka Events
    ┌─────────▼──────────────────────────────┐
    │          Apache Kafka Topics            │
    │  subscription.created                   │
    │  subscription.cancelled                 │
    │  subscription.renewed                   │
    │  invoice.generated                      │
    │  payment.processed                      │
    │  payment.failed                         │
    └──────┬──────────────────────────┬───────┘
           │                          │
    ┌──────▼──────┐          ┌────────▼───────┐
    │ PostgreSQL  │          │     Redis       │
    │  (Primary)  │          │    (Cache)      │
    └─────────────┘          └────────────────┘
```

## Project Structure

```
src/
├── modules/
│   ├── auth/              # JWT authentication
│   ├── users/             # User management
│   ├── plans/             # Subscription plans
│   ├── subscriptions/     # Subscription lifecycle
│   ├── billing/           # Invoices & payments
│   └── kafka/             # Event streaming
├── common/
│   ├── decorators/        # Custom decorators
│   ├── filters/           # Exception filters
│   ├── guards/            # Auth guards
│   └── interceptors/      # Response interceptors
├── config/                # App configuration
└── main.ts
```

## Getting Started

### Prerequisites

- Node.js >= 20
- Docker & Docker Compose

### 1. Clone & install

```bash
git clone <repo-url>
cd subscription-billing-engine
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your values
```

### 3. Start infrastructure

```bash
docker-compose up -d postgres redis zookeeper kafka
```

### 4. Run the application

```bash
# Development
npm run start:dev

# Production build
npm run build
npm run start:prod
```

### 5. Run everything with Docker

```bash
docker-compose up -d
```

## API Documentation

Swagger UI is available at: `http://localhost:3000/api/docs`

## API Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/auth/login` | User login |
| GET | `/api/v1/auth/me` | Get current user |
| POST | `/api/v1/auth/refresh` | Refresh token |

### Users
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/users` | Create user |
| GET | `/api/v1/users` | List users |
| GET | `/api/v1/users/:id` | Get user |
| PATCH | `/api/v1/users/:id` | Update user |
| DELETE | `/api/v1/users/:id` | Deactivate user |

### Plans
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/plans` | Create plan |
| GET | `/api/v1/plans` | List plans |
| GET | `/api/v1/plans/:id` | Get plan |
| PATCH | `/api/v1/plans/:id` | Update plan |
| DELETE | `/api/v1/plans/:id` | Deactivate plan |

### Subscriptions
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/subscriptions` | Create subscription |
| GET | `/api/v1/subscriptions` | List subscriptions |
| GET | `/api/v1/subscriptions/user/:userId` | User subscriptions |
| GET | `/api/v1/subscriptions/:id` | Get subscription |
| PATCH | `/api/v1/subscriptions/:id/cancel` | Cancel subscription |
| PATCH | `/api/v1/subscriptions/:id/renew` | Renew subscription |

### Billing
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/billing/invoices` | Create invoice |
| GET | `/api/v1/billing/invoices` | List invoices |
| GET | `/api/v1/billing/invoices/user/:userId` | User invoices |
| GET | `/api/v1/billing/invoices/:id` | Get invoice |
| PATCH | `/api/v1/billing/invoices/:id/void` | Void invoice |
| POST | `/api/v1/billing/payments` | Process payment |
| GET | `/api/v1/billing/payments/invoice/:id` | Invoice payments |
| GET | `/api/v1/billing/payments/user/:userId` | User payments |

## Kafka Events

| Topic | Trigger |
|-------|---------|
| `subscription.created` | New subscription |
| `subscription.updated` | Subscription update |
| `subscription.cancelled` | Cancellation |
| `subscription.renewed` | Auto/manual renewal |
| `invoice.generated` | New invoice |
| `invoice.paid` | Payment success |
| `invoice.overdue` | Past due date |
| `payment.processed` | Successful payment |
| `payment.failed` | Failed payment |
| `user.created` | New user registered |

## Kafka UI

Access the Kafka UI dashboard at: `http://localhost:8080`

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Application port |
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PORT` | `5432` | PostgreSQL port |
| `DB_USERNAME` | `postgres` | DB username |
| `DB_PASSWORD` | `postgres` | DB password |
| `DB_NAME` | `billing_engine` | Database name |
| `REDIS_HOST` | `localhost` | Redis host |
| `REDIS_PORT` | `6379` | Redis port |
| `KAFKA_BROKERS` | `localhost:9092` | Kafka brokers (comma-separated) |
| `KAFKA_GROUP_ID` | `billing-engine-group` | Consumer group ID |
| `JWT_SECRET` | *(required)* | JWT signing secret (min 10 chars) |
| `JWT_EXPIRES_IN` | `24h` | JWT expiry |

## License

MIT
