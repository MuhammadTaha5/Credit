# ClosetStock Backend

Starter REST API using Node.js, Express, TypeScript, Prisma 6 and MariaDB/MySQL.

## Setup

1. Install Node.js LTS (prefer the same major version locally and on hosting).
2. Copy `.env.example` to `.env` and fill in your database host, username and password.
3. Install dependencies: `npm install`
4. Introspect the existing database: `npx prisma db pull`
5. Generate Prisma Client: `npx prisma generate`
6. Start development server: `npm run dev`

## Test endpoints

- `GET http://localhost:5000/api/v1`
- `GET http://localhost:5000/api/v1/health`
- `GET http://localhost:5000/api/v1/health/db`

## Database safety

This project is intended to connect to the existing `bliszfaz_khadijas` database. `prisma db pull` reads the schema. Do not run `prisma migrate dev`, `prisma db push`, or destructive SQL against the production database as part of initial setup. Back up the database before any future schema change.

Keep `.env` private and never commit it to Git.
