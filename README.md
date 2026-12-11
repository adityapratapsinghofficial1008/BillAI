# BillAI — AI Gateway & Cost Dashboard

BillAI is a metadata-only gateway and multi-tenant spend dashboard that sits
between your applications/employees and LLM providers (**Groq, OpenAI,
Anthropic, Gemini**).

It authenticates gateway calls with employee-specific `X-BillAI-Key` headers,
passes the caller's provider key straight through, tracks token usage
fail-open, enforces monthly employee budgets and key revocation, and exposes a
real-time analytics dashboard.

- **Backend:** Node.js + Express, Supabase PostgreSQL (`pg`), Brevo HTTPS email
  API, JWT + bcrypt, Zod validation, Helmet, rate limiting.
- **Frontend:** React + Vite (deployed on Vercel).
- **Streaming:** both normal JSON responses and Server-Sent Events (SSE) are
  proxied unchanged.

---

## Project structure

```
BillAI/
├── client/                      # Vite + React dashboard (Vercel)
│   ├── src/
│   │   ├── components/          # Auth, OrgManager, AcceptInvite
│   │   ├── lib/api.js           # API base URL helper
│   │   ├── App.jsx
│   │   └── index.css
│   ├── .env.example
│   └── vite.config.js
│
├── server/                      # Express API + gateway (Render)
│   ├── server.js                # HTTP listener + graceful shutdown
│   ├── app.js                   # CORS, Helmet, rate limits, routes, errors
│   ├── routes/
│   │   ├── index.js
│   │   ├── gateway.routes.js    # /v1/{groq|openai|anthropic|gemini}/*
│   │   ├── auth.routes.js       # register / login / verify / reset
│   │   ├── org.routes.js        # organizations, projects, teams
│   │   ├── member.routes.js     # invites, keys, budgets, revocation
│   │   ├── dashboard.routes.js  # scoped analytics
│   │   └── pricing.routes.js    # pricing CRUD + backfill
│   ├── adapters/                # provider-specific URL/header/usage logic
│   ├── db/
│   │   ├── index.js             # pg pool + transactions
│   │   ├── migrate.js           # schema + numbered migration runner
│   │   ├── schema.sql           # clean Supabase schema
│   │   ├── migrations/          # future forward migrations
│   │   └── queries.js           # key resolution, budgets, usage logging
│   ├── lib/                     # env, errors, mailer, pricing, SSE, tokens
│   ├── middleware/              # auth, validation, rate limits, errors
│   ├── schemas/                 # Zod request schemas
│   └── .env.example
└── render.yaml                  # optional Render Blueprint
```

> The legacy `v1_migration.sql` and `v2_migration.sql` files have been removed.
> The clean rebuild is applied by `npm run migrate`; after that only files in
> `server/db/migrations/` are applied.

---

## Local development

### Quick version

1. Create a project at [supabase.com](https://supabase.com).
2. Click **Connect** in the project dashboard, choose **Session pooler**, and
   copy the connection string.
3. In `server/`, copy `.env.example` to `.env` and change these three values
   (keep every other line from the example):

   ```env
   DATABASE_URL=postgresql://...    # Session pooler string, with your DB password
   JWT_SECRET=...                   # generated below
   CLIENT_URL=http://localhost:5173
   ```

   Generate `JWT_SECRET` with:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

4. Install, migrate, and run:

   ```bash
   cd server
   npm install
   npm run check-db   # optional: verifies DATABASE_URL before migrating
   npm run migrate
   npm run dev
   ```

   `npm run migrate` creates `schema_migrations`, applies `db/schema.sql` once,
   seeds pricing, and then applies any forward migrations.

   > ⚠️ The first run is a **clean rebuild**: `db/schema.sql` drops the legacy
   > BillAI tables before recreating them. Do not run it against a database whose
   > data you need to keep.

5. Start the dashboard in a second terminal:

   ```bash
   cd client
   Copy-Item .env.example .env   # macOS/Linux: cp .env.example .env
   npm install
   npm run dev
   ```

   Open <http://localhost:5173>. Vite forwards `/api` and `/v1` to the target in
   `VITE_DEV_PROXY_TARGET`.

Check `http://localhost:3001/health/db` to confirm the database connection.

> If you previously stored real credentials in `server/.env` (for example an
> SMTP app password), revoke/rotate them. `.env` is git-ignored, but the secret
> itself should still be considered compromised if it was shared.

---

## Deploying

### Backend (Render)

1. Create a **Web Service** from this repository.
2. Set **Root Directory** to `server`.
3. Build command: `npm ci`
4. Start command: `npm start`
5. Health check path: `/health`
6. Add environment variables. The backend requires every key from
   `server/.env.example`; the production-specific ones are:
   - `NODE_ENV=production`
   - `DATABASE_URL` — Supabase **Session pooler** URI (same string as local)
   - `DATABASE_SSL=true`
   - `JWT_SECRET` — 32+ random characters
   - `CLIENT_URL=https://your-app.vercel.app`
   - `CORS_ORIGINS=https://your-app.vercel.app`
   - `GATEWAY_URL=https://your-service.onrender.com/v1/groq/chat/completions`
   - `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`
   - `TRUST_PROXY=1`

   The provider URLs, rate limits, and other tuning values can be copied
   unchanged from the example. `render.yaml` includes them already.
7. Run `npm run migrate` once from a local shell or a Render job using the
   Supabase direct/session connection.

`render.yaml` at the repository root contains the same service definition as a
starting point.

### Frontend (Vercel)

1. Import the repository and set **Root Directory** to `client`.
2. Framework preset: **Vite**.
3. Add environment variables:
   - `VITE_API_BASE_URL=https://your-service.onrender.com`
   - optional `VITE_GATEWAY_URL=https://your-service.onrender.com/v1`
4. Deploy.

SPA routing is handled by `client/vercel.json`, so `/verify`,
`/accept-invite`, and other client routes all resolve to `index.html`.

### Email (Brevo)

Create a Brevo account, verify the sender email/domain, then generate an API
key. BillAI uses `POST https://api.brevo.com/v3/smtp/email` over HTTPS, so it
works on Render's free tier even though SMTP ports are blocked.

If `BREVO_API_KEY` is empty:
- in development, emails are logged to the console and verification links are
  returned in API responses,
- in production, registration still works but verification/invite emails cannot
  be delivered until Brevo is configured.

---

## Gateway usage

All provider routes require:

```http
X-BillAI-Key: bk_emp_...
Authorization: Bearer <PROVIDER_API_KEY>   # or x-api-key for Anthropic
```

| Provider  | BillAI endpoint        | Upstream base                                      |
| --------- | ---------------------- | -------------------------------------------------- |
| Groq      | `/v1/groq/*`           | `https://api.groq.com/openai/v1/*`                 |
| OpenAI    | `/v1/openai/*`         | `https://api.openai.com/v1/*`                      |
| Anthropic | `/v1/anthropic/*`      | `https://api.anthropic.com/v1/*`                   |
| Gemini    | `/v1/gemini/*`         | `https://generativelanguage.googleapis.com/v1beta/openai/*` |

Example:

```bash
curl -N -X POST https://your-service.onrender.com/v1/groq/chat/completions \
  -H "Content-Type: application/json" \
  -H "X-BillAI-Key: YOUR_BILLAI_EMPLOYEE_KEY" \
  -H "Authorization: Bearer YOUR_GROQ_API_KEY" \
  -d '{
    "model": "openai/gpt-oss-20b",
    "stream": true,
    "messages": [{ "role": "user", "content": "Hello BillAI!" }]
  }'
```

**Windows PowerShell** — `curl` is an alias for `Invoke-WebRequest`, and `\` does
not continue lines. Use `Invoke-RestMethod` instead:

```powershell
$headers = @{
  "X-BillAI-Key"  = "YOUR_BILLAI_EMPLOYEE_KEY"
  "Authorization" = "Bearer YOUR_GROQ_API_KEY"
}
$body = @{
  model    = "openai/gpt-oss-20b"
  messages = @(@{ role = "user"; content = "Hello BillAI!" })
} | ConvertTo-Json -Depth 10

Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3001/v1/groq/chat/completions" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body $body
```

Or call the real binary as `curl.exe` (PowerShell 7 / Windows 10+) instead of
`curl`.

Streaming responses are forwarded as `text/event-stream`; usage is collected
from provider chunks (including `stream_options.include_usage` for
OpenAI-compatible providers) and logged after the stream ends.

Budget/revocation failures return JSON:

```json
{ "error": { "message": "Monthly AI budget exceeded for this employee." } }
```

---

## API overview

| Area       | Endpoints                                                                 |
| ---------- | ------------------------------------------------------------------------- |
| Auth       | `POST /api/auth/register`, `/login`, `/verify`, `/resend-verification`, `/forgot-password`, `/reset-password`, `GET /api/auth/me` |
| Hierarchy  | `GET/POST /api/organizations`, `PATCH/DELETE /api/organizations/:id`, projects, teams |
| Members    | `GET /api/teams/:id/members`, `POST /api/teams/:id/members/bulk`, revoke/unrevoke, budget, regenerate key, public accept |
| Dashboard  | `GET /api/dashboard/summary`, `/by-team`, `/by-member`, `/by-provider`, `/logs` |
| Pricing    | `GET/POST /api/pricing`, `POST /api/pricing/backfill`, `DELETE /api/pricing/:provider/:model` |

Dashboard endpoints are authenticated with `Authorization: Bearer <JWT>` and
scoped to the signed-in user's organizations. Dashboard logs store metadata
only — never prompts or completions.

---

## Health checks

- `GET /health` — process is up.
- `GET /health/db` — database is reachable.

---

## License

Distributed under the MIT License. See `LICENSE` for details.
