# Smart Farm Market

Smart Farm Market is a bilingual (English and Telugu) marketplace and market-intelligence application for Indian farmers, buyers, and market administrators. It brings crop listings, purchase requests, messaging, market-price information, and transport-aware recommendations into one web application.

## Problem and solution

Farmers can have limited access to price discovery and buyers, while buyers may struggle to find available crops and coordinate directly with producers. This project provides a shared marketplace, verified-price context, and tools to compare estimated net returns after transport costs. Data provenance and freshness are surfaced so that estimates are not presented as guaranteed prices.

## Features

- Farmer, buyer, and administrator accounts with role-restricted dashboards and API access.
- Crop listings, image uploads, listing search, purchase requests, and direct messaging.
- Market and crop reference information, price submissions, CSV price imports, price verification, trends, and audit records.
- Transport cost estimates and market recommendations based on fresh verified prices or clearly labeled imported prices linked to known geocoded markets.
- Farmer price alerts, English/Telugu UI translations, and administrator management tools.
- Optional AGMARKNET/data.gov.in live price queries when an API key is configured.

## Technology stack

- **Frontend:** React 18, Vite, React Router, Tailwind CSS, Supabase JavaScript client, Leaflet, and Recharts.
- **Backend:** Python, FastAPI, Pydantic, SQLite, PBKDF2-HMAC password hashing, and signed JWT authentication.
- **Integrations:** Optional data.gov.in AGMARKNET API; Supabase migrations and partial integration scaffolding.
- **Tests/build:** pytest and Vite production build.

## Project structure

```text
backend/
  app/api/routes/       FastAPI auth, listing, market, trade, tools, and admin routes
  app/core/             Environment configuration and authentication/security helpers
  app/db/               Local SQLite schema, seed reference data, and optional gateways
  app/services/         AGMARKNET, CSV import, alerts, geography, recommendations, and transport logic
  scripts/              Secure admin provisioning, local role promotion, and CSV import
  tests/                Backend integration and AGMARKNET tests
frontend/
  src/components/       Shared layout, maps, charts, and route protection
  src/context/          Authentication and language state
  src/pages/            Public, farmer, buyer, and admin screens
  src/services/         Backend API and optional Supabase client
supabase/migrations/    Database schema, RLS policy, and reference-data SQL
```

## Requirements

- Python 3.10 or later (Python 3.12 recommended).
- Node.js 18 or later and npm.
- Optional: a data.gov.in account/API key for live AGMARKNET requests.

## Get started

Clone the repository and enter its folder:

```bash
git clone https://github.com/Thulasikonetisetty/-Smart-Farm-Market.git Smart-Farm-Market
cd Smart-Farm-Market
```

### Backend (local development)

From the project root:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` as needed. Local SQLite is the supported end-to-end mode. Set `JWT_SECRET_KEY` to a private random value to keep sessions valid across server restarts; if left empty, the backend generates a new in-memory key each time it starts. Never commit `.env` or send the key to the frontend.

Provision an administrator interactively; the password is requested without echoing it to the terminal:

```powershell
python scripts/provision_admin.py --email admin@example.invalid --mobile 9000000000
```

Start the API:

```powershell
python -m uvicorn app.main:app --reload --port 8000
```

The API is available at `http://localhost:8000`; OpenAPI documentation is at `http://localhost:8000/docs`.

### Import the supplied market-price CSV

The root `9ef84268-d588-465a-a308-a864a43d0070.csv` file can be imported from the backend directory after configuring local SQLite:

```powershell
python scripts/import_market_prices_csv.py ..\9ef84268-d588-465a-a308-a864a43d0070.csv --price-unit INR/quintal
```

The importer validates the expected AGMARKNET CSV columns, dates, numeric values, and `min <= modal <= max`. The CSV contains no explicit unit column, so the operator must explicitly confirm `INR/quintal`; other unit declarations are rejected. Before writing changes, it creates a timestamped backup in `backend/backups/`. Repeated imports upsert by state, district, market, commodity, variety, grade, and arrival date rather than duplicating rows. The same importer is available to administrators under the Admin Dashboard's price-import panel; updated CSV uploads must use the same schema and confirm the same unit.

Imported rows are labeled `Imported CSV (authenticity not independently verified)` and remain unverified. Price comparisons include them, but recommendation calculations only use an imported record when its state, district, and market exactly match an existing market record with stored coordinates. The importer does not invent market names or coordinates. Unmatched records remain searchable in price comparisons and are excluded from distance-based recommendations until verified market-coordinate data is added separately. Imported CSV prices do not trigger verified-price alerts. Live AGMARKNET API configuration remains available independently for future use.

### Frontend

In a second terminal from the project root:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173`. The default frontend API URL points to the local backend. To build the static production bundle, run `npm run build` in `frontend`.

### Environment variables

`backend/.env.example` and `frontend/.env.example` are safe templates. Configure private values only in ignored `.env` files or your deployment secret manager.

| Variable | Where | Purpose |
|---|---|---|
| `APP_ENV` | Backend | Runtime environment; use `production` for a deployment. |
| `DATA_BACKEND_MODE` | Backend | Keep `local` for the supported end-to-end SQLite implementation. |
| `LOCAL_SQLITE_PATH` | Backend | Local database file path. The file is private and is not included in Git. |
| `LOCAL_UPLOAD_DIR` | Backend | Local user-upload directory; contents are ignored by Git. |
| `JWT_SECRET_KEY` | Backend only | Private JWT signing key; production requires at least 32 characters. |
| `CORS_ORIGINS` | Backend | Comma-separated allowed browser origins. |
| `DATA_GOV_IN_API_KEY` | Backend only | Optional API key for live AGMARKNET price requests. |
| `DATA_GOV_IN_RESOURCE_ID` | Backend | AGMARKNET resource identifier. |
| `PRICE_FRESHNESS_MAX_DAYS` | Backend | Maximum age for prices used in recommendations. |
| `VITE_API_BASE_URL` | Frontend | Backend API base URL, normally `http://localhost:8000/api/v1`. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Frontend | Optional public config for the currently unused Supabase browser client; browser-exposed values only. |

Never put `SUPABASE_SERVICE_ROLE_KEY`, database credentials, private API keys, or JWT signing secrets in a `VITE_*` variable: Vite embeds those values into browser assets.

## Data sources and limitations

- **Live prices:** AGMARKNET/data.gov.in responses are live only when the backend API key is configured and the external service responds successfully. Availability, coverage, quotas, and freshness depend on that service.
- **AGMARKNET status:** Price pages distinguish missing configuration, connection/HTTP failures, invalid responses, and empty results. Administrator sync feedback reports fetched and saved records, plus records skipped for missing market matches or source dates; these status messages follow the selected English or Telugu language.
- **Local/reference data:** Crop and market names are seeded reference data, not live inventory or guaranteed market prices. User-created listings, accounts, messages, and locally submitted prices are stored in the local SQLite database.
- **Imported CSV prices:** CSV rows are displayed separately from live API data and are not independently authenticated. They are labeled unverified; they may contribute to a recommendation only when linked to an existing geocoded market, and any resulting estimate should be treated cautiously. The importer does not invent missing market coordinates.
- **Location and transport estimates:** Some origins resolve to built-in district reference points, not a farmer's exact pickup location. Seeded market coordinates are static reference data without stored source metadata. Distances and costs are indicative estimates, not live routes or carrier quotes. In the currently imported dataset, none of the 10,206 rows matches a seeded market coordinate; imported-price recommendations remain unavailable until facility-level locations can be verified.
- **Demonstration and verified prices:** Manually submitted prices remain pending until an administrator verifies them. Recommendations use sufficiently fresh verified records or explicitly labeled imported CSV rows with existing market coordinates; without usable data the API withholds the recommendation. Sample/demo data must not be interpreted as a current quote.
- **Local-only data:** SQLite databases, database backups, pytest artifacts, and uploaded files are excluded from Git. A new clone starts with a new local database; it does not contain this machine's user accounts or data. Back up private local data separately before changing or relocating it.
- **Supabase status:** The Supabase SQL migrations and some auth/storage gateway code are scaffolding, not a complete cloud backend. Application records are still read from and written to local SQLite, `DATABASE_URL` is currently unused, and the Supabase auth path is not a verified end-to-end flow. Do not select `DATA_BACKEND_MODE=supabase` for production or assume that running migrations moves application data to Supabase.
- **Deployment:** The project is suitable for local development and demonstration after configuration. Production deployment needs a deliberate database/auth integration, secure secret management, HTTPS, deployment-specific CORS, and operational backups/monitoring. No production service is included.

## Tests

Run the backend tests from `backend`:

```powershell
python -m pytest -q
```

Run the frontend production build from `frontend`:

```powershell
npm run build
```

The backend tests use temporary databases and cover authentication and role checks, listings and upload validation, purchase requests, messaging, market prices, alerts, administrator verification, recommendation freshness, transport estimates, and AGMARKNET response handling.

## Security and privacy

- Never commit `.env` files, API keys, JWT secrets, real database files/backups, private uploads, or real user exports.
- The frontend stores its bearer token in browser `localStorage`; protect user browsers from cross-site scripting and use HTTPS for any deployed instance.
- Admin routes enforce roles on the backend. Create admin accounts through the interactive CLI and do not share credentials.
- Rotate any credential that has ever been committed or otherwise exposed; removing it from the latest source alone does not invalidate it.
