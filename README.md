# Unidos API

### RESTful Backend for Football Team Management

Unidos API is the backend service powering Unidos FC, a mobile platform designed to manage amateur football teams.

The API provides a centralised backend for player management, match records, performance rankings, financial operations, monthly payments, disciplinary records, trophies and interactive quizzes.

Built with Node.js, Express and PostgreSQL, the application follows a modular route-based architecture and uses Prisma ORM for database access and schema management.

## Key Features

- **Authentication & Authorisation** — JWT-based authentication with role-based administrative access.
- **Player Management** — Registration, profiles, statistics, player categories and profile photo processing.
- **Match Management** — Match creation, lineups, goals, cards, results and Man of the Match records.
- **Performance Rankings** — Dynamic player rankings based on configurable scoring rules.
- **Financial Management** — Income, expenses, transaction records and financial summaries.
- **Monthly Payments** — Membership fee generation, payment tracking and financial integration.
- **Disciplinary Management** — Player suspensions, reasons and associated financial records.
- **Trophy Management** — Trophy creation and player achievement assignments.
- **Quiz System** — Quiz creation, activation, answers and performance tracking.
- **Team Settings** — Configurable membership fees, disciplinary penalties and ranking criteria.
- **Content Management** — Dynamic team information, rules, biographies and sponsor content.

## Technology Stack

| Category | Technology |
|---|---|
| Runtime | Node.js |
| Backend Framework | Express 5 |
| Language | JavaScript |
| Database | PostgreSQL |
| ORM | Prisma 7 |
| Database Driver | node-postgres (`pg`) |
| Authentication | JSON Web Tokens (JWT) |
| Password Hashing | bcrypt |
| Validation | express-validator |
| Image Processing | Sharp |
| SMS Integration | Twilio |
| Email Library | Nodemailer |
| Cloud Storage | AWS S3 |
| Scheduled Tasks | node-cron |
| Environment Configuration | dotenv |
| Unique Identifiers | UUID |

## Architecture

The API follows a modular architecture, separating application configuration, routes, middleware, database access and utility functions.

### Project Structure

```text
unidos-api/
│
├── prisma/
│   ├── migrations/
│   ├── schema.prisma
│   └── seed.js
│
├── scripts/
│   └── create-hidden-admin.js
│
├── src/
│   ├── lib/
│   │   ├── prisma.js
│   │   └── sms.js
│   │
│   ├── middlewares/
│   │   ├── auth.js
│   │   ├── errorHandler.js
│   │   └── idempotency.js
│   │
│   ├── routes/
│   │   ├── auth.js
│   │   ├── players.js
│   │   ├── matches.js
│   │   ├── financial.js
│   │   ├── monthlyPayments.js
│   │   ├── suspensions.js
│   │   ├── trophies.js
│   │   ├── playerTrophies.js
│   │   ├── ranking.js
│   │   ├── quizzes.js
│   │   ├── settings.js
│   │   └── content.js
│   │
│   ├── utils/
│   │   ├── cpf.js
│   │   ├── otp.js
│   │   ├── phone.js
│   │   └── profilePhoto.js
│   │
│   ├── app.js
│   └── server.js
│
├── uploads/
│   └── profile-photos/
│
├── backup-s3.js
├── prisma.config.ts
├── package.json
├── .env.example
└── .env.production.example
```

### Main Components

| Component | Responsibility |
|---|---|
| `src/app.js` | Express application configuration and route registration |
| `src/server.js` | Server startup and scheduled backup execution |
| `src/routes/` | REST API endpoints and business operations |
| `src/middlewares/` | Authentication, authorisation, error handling and idempotency |
| `src/lib/prisma.js` | PostgreSQL connection through Prisma |
| `src/lib/sms.js` | SMS delivery integration |
| `src/utils/` | CPF validation, OTP generation, phone handling and image processing |
| `prisma/schema.prisma` | Database models, relationships and enums |
| `prisma/migrations/` | Database migration history |
| `backup-s3.js` | PostgreSQL backup and AWS S3 upload |

## Database Design

The application uses PostgreSQL as its relational database, with Prisma ORM managing database access and migrations.

### Main Data Models

| Model | Description |
|---|---|
| Player | Player profiles, credentials and administrative permissions |
| Match | Football match records and results |
| MatchPlayer | Player participation, lineups, goals and disciplinary cards |
| MatchBlueCard | Blue card records |
| FinancialTransaction | Income and expense transactions |
| MonthlyPayment | Monthly membership fee records |
| Suspension | Player suspension information |
| Trophy | Trophy definitions and scoring configuration |
| PlayerTrophy | Player trophy assignments and quantities |
| Quiz | Quiz questions and configuration |
| QuizAnswer | Player answers and results |
| Settings | Financial and ranking configuration |
| Content | Dynamic application content |
| IdempotencyKey | Request deduplication records |

### Database Relationships

The data model uses relational associations to connect players with matches, financial records, payments, suspensions, trophies and quiz answers.

Prisma migrations are maintained in the `prisma/migrations` directory to track database schema changes.

## Authentication & Authorisation

The API uses JSON Web Tokens (JWT) to authenticate users.

### Authentication Flow

1. The client submits CPF and password credentials.
2. The API retrieves the corresponding player record.
3. bcrypt verifies the submitted password against the stored password hash.
4. The API generates a signed JWT containing the authenticated user's identity and administrative status.
5. The client uses the token to access protected endpoints.

### Access Control

The API implements two main middleware components:

- `authMiddleware`: verifies the Bearer token and identifies the authenticated user.
- `adminMiddleware`: restricts administrative operations to users with administrative permissions.

Protected requests must include:

```http
Authorization: Bearer YOUR_JWT_TOKEN
```

### Password Security

- Passwords are hashed using bcrypt.
- Password changes require current password verification.
- Administrative password changes can require the player to change their password on the next login.
- Password recovery uses OTP verification through SMS.
- Password reset tokens have a limited validity period.

### Password Recovery with SMS

The password recovery process integrates Twilio for SMS delivery.

#### Recovery Workflow

1. The user submits their CPF and phone number.
2. The API validates the player's identity.
3. A six-digit OTP code is generated and sent through the configured SMS provider.
4. The user submits the verification code.
5. The API validates the OTP and generates a short-lived reset token.
6. The user submits a new password using the reset token.

#### OTP Configuration

- OTP validity: 5 minutes.
- Password reset token validity: 10 minutes.
- Development mode supports a test SMS provider.
- Production mode supports Twilio.

## Idempotency & Request Handling

The API implements an idempotency middleware to prevent duplicate POST operations.

This is particularly useful when mobile clients retry requests because of network interruptions or delayed responses.

### How It Works

- Requests are identified by authenticated user, HTTP method, endpoint and request body hash or request identifier.
- Previously completed requests can return their stored response.
- Requests already being processed are handled without executing the same operation again.
- Idempotency records are stored in PostgreSQL.

Clients can provide an identifier through:

```http
Idempotency-Key: unique-request-id
```

The middleware also supports `X-Idempotency-Key`, `X-Request-Id` and a `requestId` field in the request body.

The deduplication window is five minutes.

## API Endpoints

The API exposes modular REST endpoints grouped by domain.

**Base URL for local development:**

```text
http://localhost:3000
```

### Health Check

| Method | Endpoint | Access |
|---|---|---|
| GET | `/health` | Public |

### Authentication

| Method | Endpoint | Access |
|---|---|---|
| POST | `/auth/login` | Public |
| POST | `/auth/logout` | Authenticated |
| POST | `/auth/change-password` | Authenticated |
| POST | `/auth/admin/change-password` | Admin |
| POST | `/auth/recover-password/verify-identity` | Public |
| POST | `/auth/recover-password/verify-code` | Public |
| POST | `/auth/recover-password/reset` | Public |

### Players

| Method | Endpoint | Access |
|---|---|---|
| GET | `/players` | Authenticated |
| GET | `/players/birthdays` | Authenticated |
| GET | `/players/:id` | Authenticated |
| GET | `/players/:id/stats` | Authenticated |
| POST | `/players` | Admin |
| PUT | `/players/:id` | Admin |
| DELETE | `/players/:id` | Admin |

### Matches

| Method | Endpoint | Access |
|---|---|---|
| GET | `/matches` | Authenticated |
| GET | `/matches/:id` | Authenticated |
| POST | `/matches` | Admin |
| PUT | `/matches/:id` | Admin |
| DELETE | `/matches/:id` | Admin |

### Financial Management

| Method | Endpoint | Access |
|---|---|---|
| GET | `/financial/transactions` | Authenticated |
| GET | `/financial/summary` | Authenticated |
| POST | `/financial/transactions` | Admin |
| PUT | `/financial/transactions/:id` | Admin |
| DELETE | `/financial/transactions/:id` | Admin |

### Other Modules

| Resource | Base Endpoint | Description |
|---|---|---|
| Monthly Payments | `/monthly-payments` | Membership fee management |
| Suspensions | `/suspensions` | Player disciplinary records |
| Trophies | `/trophies` | Trophy management |
| Player Trophies | `/player-trophies` | Player achievement assignments |
| Rankings | `/ranking` | Player performance rankings |
| Quizzes | `/quizzes` | Quiz management and answers |
| Settings | `/settings` | Team and ranking configuration |
| Content | `/content` | Dynamic application content |

All routes are registered in `src/app.js`. Access requirements vary by operation, with administrative middleware protecting management endpoints.

## Example API Requests

### Login

**Request**

```http
POST /auth/login
Content-Type: application/json
```

```json
{
  "cpf": "12345678909",
  "password": "your-password"
}
```

**Response**

```json
{
  "token": "your-jwt-token",
  "player": {
    "id": "player-uuid",
    "fullName": "John Smith",
    "nickname": "John",
    "isAdmin": false,
    "mustChangePassword": false
  }
}
```

### Retrieve Players

**Request**

```http
GET /players
Authorization: Bearer YOUR_JWT_TOKEN
```

Optional query parameters:

```http
GET /players?category=novos
GET /players?suspended=true
GET /players?suspended=false
```

### Create a Match

**Request**

```http
POST /matches
Authorization: Bearer YOUR_ADMIN_TOKEN
Content-Type: application/json
```

```json
{
  "date": "2026-03-29T15:00:00.000Z",
  "category": "novos",
  "goalsFor": 3,
  "goalsAgainst": 1,
  "team1Color": "#FF0000",
  "team2Color": "#0000FF",
  "manOfTheMatchId": "player-uuid",
  "players": [
    {
      "playerId": "player-uuid",
      "team": "team1",
      "role": "starter",
      "goals": 1,
      "ownGoals": 0,
      "yellowCard": false,
      "secondYellowCard": false,
      "redCard": false
    }
  ]
}
```

The match creation logic validates lineup requirements, team colours, player suspensions and the Man of the Match selection.

The API also derives the match result from the score and generates applicable financial penalties for disciplinary cards.

## Business Logic

### Match Management

Match operations include:

- Match creation and editing.
- Team lineups and substitutes.
- Individual goals and own goals.
- Yellow, second yellow and red cards.
- Blue card records.
- Match results and observations.
- Man of the Match selection.
- Validation of suspended players.

### Financial Operations

Financial management supports:

- Income and expense transactions.
- Transaction categories.
- Pending and completed transaction statuses.
- Financial summaries.
- Monthly membership fees.
- Automatic financial records associated with disciplinary penalties.

The financial summary considers completed transactions.

### Player Rankings

Player rankings are calculated using configurable scoring rules.

The ranking system considers:

- Match attendance.
- Wins and draws.
- Goals and own goals.
- Disciplinary cards.
- Man of the Match awards.
- Monthly membership payments.
- Correct quiz answers.

Scoring values are managed through the application settings.

### Profile Photo Processing

The API accepts profile images as Base64 data URLs.

Sharp is used to:

- Resize images to a maximum width of 800 pixels.
- Convert images to JPEG.
- Compress images using JPEG quality settings.
- Store processed images in the `uploads/profile-photos` directory.

Uploaded files are served through the `/uploads` static route.

## Environment Variables

Create a `.env` file in the project root.

The repository provides `.env.example` and `.env.production.example` as configuration references.

### Local Development

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/unidos_db?schema=public"

JWT_SECRET="your-strong-secret"
PORT=3000
BCRYPT_ROUNDS=10

SMS_PROVIDER="test"
SMS_COUNTRY_CODE="55"
SMS_APP_NAME="UNIDOS API"

TWILIO_ACCOUNT_SID=""
TWILIO_AUTH_TOKEN=""
TWILIO_MESSAGING_SERVICE_SID=""
TWILIO_FROM_NUMBER=""
```

### Production Configuration

Production deployment is configured for Railway.

Important environment variables include:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `NODE_ENV` | Application environment |
| `PORT` | Server port |
| `JWT_SECRET` | JWT signing secret |
| `BCRYPT_ROUNDS` | Password hashing cost factor |
| `SMS_PROVIDER` | SMS provider (`test` or `twilio`) |
| `SMS_COUNTRY_CODE` | Default phone country code |
| `SMS_APP_NAME` | Application name used in OTP messages |
| `TWILIO_ACCOUNT_SID` | Twilio account identifier |
| `TWILIO_AUTH_TOKEN` | Twilio authentication token |
| `TWILIO_MESSAGING_SERVICE_SID` | Twilio messaging service |
| `TWILIO_FROM_NUMBER` | SMS sender number |

SMTP variables are also documented in the production example configuration for future email integration.

**Important:** Never commit real credentials, database passwords, JWT secrets or provider tokens to version control.

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/heullersuarez/unidos-api.git

cd unidos-api
```

### 2. Install Dependencies

```bash
npm install
```

The installation process generates the Prisma Client through the configured `postinstall` script.

### 3. Configure Environment Variables

Create a `.env` file based on the example:

```bash
cp .env.example .env
```

Configure your PostgreSQL connection and JWT secret.

Make sure the database exists and is accessible.

### 4. Run Database Migrations

```bash
npx prisma migrate dev
```

This applies development migrations to your PostgreSQL database.

### 5. Start the Development Server

```bash
npm run dev
```

The development server runs using Nodemon.

Alternatively:

```bash
npm start
```

The production start script applies pending Prisma migrations before starting the Node.js server.

### 6. Verify the API

Open the health check endpoint:

```http
GET http://localhost:3000/health
```

Expected response:

```json
{
  "status": "ok"
}
```

## Available Scripts

| Command | Description |
|---|---|
| `npm start` | Applies production migrations and starts the server |
| `npm run dev` | Starts the development server with Nodemon |
| `npm run prisma:generate` | Generates the Prisma Client |
| `npm run prisma:migrate` | Runs development migrations |
| `npm run prisma:seed` | Executes the development seed script |
| `npm run backup:now` | Executes a database backup to AWS S3 |
| `npm test` | Test script placeholder; automated tests are not configured |

**Note:** The seed script deletes existing application data and is blocked when `NODE_ENV=production`. Use it only in a disposable development database.

## Error Handling

The API uses a centralised error-handling middleware and a consistent JSON error structure.

### Standard Error Response

```json
{
  "error": "Descriptive error message"
}
```

### HTTP Status Codes

| Status | Description |
|---|---|
| 200 | Successful request |
| 201 | Resource successfully created |
| 400 | Invalid data or business rule violation |
| 401 | Missing, invalid or expired authentication token |
| 403 | Insufficient permissions |
| 404 | Resource not found |
| 409 | Resource conflict or duplicate request |
| 500 | Internal server error |

## Database Backups

The application includes automated PostgreSQL backup functionality using AWS S3.

### Backup Process

1. `pg_dump` creates a PostgreSQL database dump.
2. The dump is compressed using gzip.
3. The resulting file is uploaded to an AWS S3 bucket.
4. The temporary local backup file is removed.

### Scheduled Backups

When `NODE_ENV=production`, the server schedules a daily backup at 02:00 UTC using node-cron.

### Required AWS Variables

```env
AWS_ACCESS_KEY_ID=""
AWS_SECRET_ACCESS_KEY=""
AWS_BUCKET=""
AWS_REGION="us-east-1"
```

Backups can also be triggered manually:

```bash
npm run backup:now
```

The backup process requires `pg_dump` to be available in the runtime environment.

## Deployment

The production configuration is designed for deployment on Railway.

The deployment setup uses:

- Railway application service.
- Railway PostgreSQL service.
- Environment variables configured in the Railway dashboard.
- Prisma migrations executed during application startup.
- Twilio integration for production SMS delivery.
- AWS S3 for database backups.

The production server listens on the port supplied through the `PORT` environment variable.

## Future Improvements

Potential areas for future development include:

- Automated unit and integration tests.
- API documentation using OpenAPI / Swagger.
- Rate limiting for authentication and password recovery endpoints.
- Expanded request validation and monitoring.
- Structured application logging.
- Improved backup retention and recovery procedures.
- CI/CD automation.
- Expanded API observability.

## Related Repositories

- **Mobile Frontend:** [Unidos FC](https://github.com/heullersuarez/unidos) — React Native and Expo mobile application that consumes this API and provides the football team management interface.

## About the Project

Unidos API was developed to support the operational needs of an amateur football team management platform.

The project demonstrates practical backend development involving REST API design, authentication, relational database modelling, business logic, third-party integrations, file processing and cloud infrastructure.

## Author

**Heuller Soares**

Full Stack Developer

- GitHub: [github.com/heullersuarez](https://github.com/heullersuarez)
- LinkedIn: [linkedin.com/in/heuller-soares](https://www.linkedin.com/in/heuller-soares/)
