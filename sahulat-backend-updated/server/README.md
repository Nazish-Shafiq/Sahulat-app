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

3. Copy `.env.example` to `.env` in this `server` directory and fill in your own configuration. `server.js` loads this file from the server directory regardless of the terminal's current directory. Never commit `.env`.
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
- `MONGO_URI`: required MongoDB Atlas connection string
- `JWT_SECRET`: required random secret of at least 32 non-whitespace characters. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and put the output after `JWT_SECRET=` in `.env`. The sample placeholder is intentionally invalid and must be replaced.
- `JWT_EXPIRES_IN`: JWT lifetime (default `7d`)
- `ADMIN_INVITE_CODE`: private code required for Admin registration; configure it if Admin registration is needed
- `CORS_ORIGINS`: comma-separated exact frontend origins, e.g. `http://localhost:5173`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: provider document storage credentials; all three are needed for Cloudinary uploads
- `SAHULAT_DATA_DIR`: optional path to clean dataset files
- `MONGO_TEST_URI`: optional isolated test MongoDB URI for the HTTP smoke test; must not point to the configured application cluster

The application fails at startup with a clear error if `JWT_SECRET` is missing or shorter than 32 characters. `MONGO_URI` is also required to connect the application database. `PORT`, `JWT_EXPIRES_IN`, and `CORS_ORIGINS` have defaults; Cloudinary and admin-invite settings are only needed for their related features.

Example format (replace every placeholder with your own values):

```dotenv
PORT=5000
MONGO_URI=mongodb+srv://<DB_USERNAME>:<URL_ENCODED_DB_PASSWORD>@<CLUSTER_HOST>/sahulat_app?retryWrites=true&w=majority
JWT_SECRET=<output of the secure-secret command above>
JWT_EXPIRES_IN=7d
ADMIN_INVITE_CODE=<private admin invite code>
CORS_ORIGINS=http://localhost:5173
CLOUDINARY_CLOUD_NAME=<your cloud name>
CLOUDINARY_API_KEY=<your API key>
CLOUDINARY_API_SECRET=<your API secret>
```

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
