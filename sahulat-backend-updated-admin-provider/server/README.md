# Sahulat Backend

Node.js, Express, MongoDB Atlas/Mongoose and Socket.IO backend for the Sahulat services marketplace.

## Requirements

- Node.js 18+ (use a currently supported LTS release)
- MongoDB Atlas connection with transaction support (replica set / Atlas cluster)
- Cloudinary account for provider document uploads

## Setup

1. Open a terminal in this `server` directory.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and fill in your own credentials. Never commit `.env`.
4. Start the development server:

   ```bash
   npm run dev
   ```

   Or start normally:

   ```bash
   npm start
   ```

The server uses the existing `sahulat_app` database name from `config/db.js`. Do not change the connection or database settings unless you intentionally plan a migration.

## Environment variables

- `PORT`: API port (default `5000`)
- `MONGO_URI`: MongoDB Atlas connection string
- `JWT_SECRET`: random secret of at least 32 characters
- `JWT_EXPIRES_IN`: JWT lifetime (default `7d`)
- `ADMIN_INVITE_CODE`: private code required for Admin registration
- `CORS_ORIGINS`: comma-separated exact frontend origins, e.g. `http://localhost:5173`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: provider document storage credentials
- `SAHULAT_DATA_DIR`: optional path to clean dataset files
- `MONGO_TEST_URI`: optional isolated test MongoDB URI for the HTTP smoke test; must not point to the configured application cluster

## Scheduling rules

- Every active service must have a real `durationMinutes` value (whole minutes, 1–1440).
- Admin must configure duration before activating a service for booking.
- Provider availability creation requires timezone-aware ISO-8601 `startsAt` and `endsAt` timestamps, as well as `date` and a display `slot` label.
- Availability intervals that overlap for the same provider are rejected.
- Booking end time is calculated from the service duration. Booking must fit completely inside the selected availability interval.
- When importing historical services without a duration, the importer stores them as inactive. Do not invent service durations.
- Availability CSV rows need explicit start and end timestamp columns to be imported for scheduling. Label-only slots are skipped because their real interval cannot be inferred safely.

## Tests

Run unit and component tests:

```bash
npm test
```

The test command runs the Node test suite. The HTTP smoke test is skipped unless `MONGO_TEST_URI` is configured for a separate isolated test cluster. Never point `MONGO_TEST_URI` at the live application database.

## Dataset tools

Analyze files under `data/`:

```bash
npm run analyze:data
```

Run a dry-run import (default; does not write to MongoDB):

```bash
npm run import:clean
```

Actual import requires an explicit command and a correctly configured database. Review the dry-run report and back up data before considering it:

```bash
npm run import:clean:execute
```

Do not run the execute command unless you have reviewed and explicitly approved the import.

## Development sample data

The seed script is a development-only, additive operation. Its default mode is a
dry run and does not connect to MongoDB:

```bash
npm run seed
```

To write sample data, configure the backend `.env` for an isolated development
database named `sahulat_app`, set `NODE_ENV=development`, and run:

```bash
npm run seed -- --confirm-write
```

The script requires an interactive confirmation that includes the connected
MongoDB host and database name. It uses a transaction, inserts only missing
seed records, and never deletes or overwrites existing users, profiles,
transactions, or other records. Review the target carefully before confirming.
Seeded Admin development credentials are
`admin.seed@sahulat.test` / `Sahulat-Dev-Only-2026!`. The same password is used
for the synthetic seeded Customer and Provider accounts. These credentials are
for local development only; if an account with a seed email already exists,
the script preserves it and does not reset its password.


## Admin-managed accounts and provider-owned services

Customer and Provider self-registration is disabled. The public legacy endpoints
`POST /api/auth/register/customer` and `POST /api/auth/register/provider`
return HTTP 403. The first Admin is still created using
`POST /api/auth/register/admin` with the private `ADMIN_INVITE_CODE`.

After logging in as Admin, use the protected endpoints:

- `POST /api/admin/users/customers` — create a Customer and initialize their PKR wallet.
- `POST /api/admin/users/providers` — create a Provider profile in Pending verification state.
- `GET /api/admin/users?role=Customer|Provider|Admin&page=1&limit=20` — list accounts.

Example Customer request:

```json
{
  "name": "Customer Example",
  "email": "customer@example.test",
  "password": "Use-A-Unique-Password",
  "phone": "+923001234567",
  "area": "Gulshan",
  "city": "Karachi",
  "preferredLanguage": "English"
}
```

Example Provider request:

```json
{
  "name": "Provider Example",
  "email": "provider@example.test",
  "password": "Use-A-Unique-Password",
  "providerName": "Provider Example Services",
  "category": "Home Services",
  "areasServed": ["Gulshan", "North Nazimabad"],
  "yearsExperience": 3
}
```

The newly created user receives no automatic login token. Admin should provide
initial credentials to the account holder through a secure channel. Passwords
are hashed by the User model before storage.

### Provider-owned service management

Only an approved Provider can publish and manage their own services:

- `GET /api/services/mine` — list services owned by the logged-in Provider.
- `POST /api/services` — create a service owned by the logged-in Provider.
- `PATCH /api/services/:serviceId` — update an owned service.
- `DELETE /api/services/:serviceId` — deactivate an owned service.

Admin continues to manage global catalog services through the existing service
endpoints. Public `GET /api/services` returns active services and includes
provider summary information when a service is provider-owned.

A provider-owned service is also linked to the Provider profile's `serviceIds`.
Booking creation now verifies that the selected service is offered by the
selected Provider. Existing global catalog services remain compatible when
they are associated with a Provider through that Provider's `serviceIds`.

No collection is dropped or renamed. The new `providerId` field is optional,
so existing service documents remain readable without a database migration.
