# Sahulat backend update notes

## Changes in this update

### Admin-managed Customer and Provider accounts
- Public `POST /api/auth/register/customer` is disabled (HTTP 403).
- Public `POST /api/auth/register/provider` is disabled (HTTP 403).
- Admin can create Customer accounts using `POST /api/admin/users/customers`.
- Admin can create Provider accounts using `POST /api/admin/users/providers`.
- Admin can list accounts using `GET /api/admin/users`.
- All `/api/admin/*` routes require a valid JWT and the Admin role.
- Customer creation also creates a zero-balance PKR wallet in the same MongoDB transaction.
- Provider creation starts with `verificationStatus: Pending` and `verified: false`.
- New managed accounts do not receive an automatic login token.
- Password hashing remains in the existing User model bcrypt hook.

### Provider-owned services
- `services` documents now support an optional `providerId` reference. Existing records remain compatible.
- Approved Providers can create services using `POST /api/services`.
- Providers can list their own services using `GET /api/services/mine`.
- Providers can update/deactivate only services whose `providerId` matches their Provider profile.
- Admin global catalog service management remains available.
- Public service listing returns active services and populates safe provider summary fields.
- Booking creation verifies that the chosen service belongs to, or is assigned to, the chosen Provider.

## API examples

Admin create Customer:
`POST /api/admin/users/customers`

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

Admin create Provider:
`POST /api/admin/users/providers`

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

Provider create service (after Admin approval):
`POST /api/services`

```json
{
  "category": "Home Services",
  "serviceName": "Home Cleaning",
  "minPricePKR": 2500,
  "maxPricePKR": 5000,
  "durationMinutes": 120,
  "isActive": true
}
```

All protected requests require:
`Authorization: Bearer <admin-or-provider-jwt>`

## Compatibility and data safety
- No collections were dropped or renamed.
- No live database was accessed or modified during this code update.
- `providerId` is optional, so existing service documents remain valid.
- Existing Admin-created catalog services remain supported.
- Configure credentials only in the local `server/.env`; `.env` is not included in this archive.

## Verification limits
- JavaScript syntax checks passed.
- Full automated tests could not be completed in this environment because dependency installation timed out and `mongoose` was unavailable. Run `npm install` and `npm test` locally before relying on this build.
- MongoDB transaction/API integration was not tested against the user's Atlas database.
