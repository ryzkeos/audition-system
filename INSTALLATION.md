# Installation

How to set up and run the Audition System.

## Prerequisites

- Node.js 22 or newer and npm.
- No database server is needed. The backend uses a local SQLite file.

## Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and set at least:

| Variable | What it does |
| --- | --- |
| `SEED_ADMIN_EMAIL` | the email of the first admin, created by `npm run seed` |
| `SEED_ADMIN_PASSWORD` | the password of that admin, change it |
| `FRONTEND_ORIGIN` | the browser origins allowed by cors, comma separated |
| `ALLOW_LAN_ORIGINS` | `true` lets other devices on the network use the app |
| `MAX_UPLOAD_MB` | the upload limit, 10 MB by default |

Then, in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

## Run

```bash
# backend
cd backend
npm run seed
npm run dev

# frontend, in a second terminal
cd frontend
npm run dev
```

- Backend: http://localhost:4003
- Frontend: http://localhost:6003
- The frontend proxies `/api` to the backend, so another device on the network only needs port 6003.
- The database is `backend/data/audition.db` and the uploads are in `backend/uploads`.
- `npm run seed:demo` loads the demo records on top of the first admin.

## Checks

```bash
cd backend && npm test && npm run typecheck
cd frontend && npm run typecheck && npm run build
```

## Notes

- The password reset is off by default. Turn it on with `PASSWORD_RESET_ENABLED=true` when you need it.
- The detailed reference of the system is in `docs/audisys-reference.md`.
- The SQLite file and the uploads are local and are not committed. Delete the database file to recreate it on the next start.
