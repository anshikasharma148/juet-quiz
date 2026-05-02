# JUET Quiz Portal

Quiz portal for Jaypee University of Engineering and Technology (JUET) with role-based access for Students, Faculties, and Admin.

## Tech Stack

- **Frontend:** Next.js 14 (App Router), Tailwind CSS, TypeScript
- **Backend:** Node.js, Express, TypeScript, MySQL2
- **Database:** MySQL (host on your server)

## Setup

1. Create MySQL database and user on your server (e.g. create database `juetquiz`).
2. Copy `backend/.env.example` to `backend/.env` and fill in DB credentials, JWT_SECRET, FRONTEND_URL. Optionally set ADMIN_EMAIL and ADMIN_PASSWORD for seed.
3. Run database schema: `mysql -u user -p juetquiz < backend/database/schema.sql` (or run the SQL file in your MySQL client). If the database already existed, run migrations: `migration-add-rejected-at.sql` and `migration-add-deleted-at.sql` (e.g. `mysql -u user -p juetquiz < backend/database/migration-add-rejected-at.sql` then `mysql -u user -p juetquiz < backend/database/migration-add-deleted-at.sql`).
4. Seed admin user: `npm run db:seed` (run from project root; ensure backend/.env is set so the script can connect to MySQL).
5. Install dependencies: `npm install` (from project root).
6. For frontend API URL: copy `frontend/.env.local.example` to `frontend/.env.local` and set `NEXT_PUBLIC_API_URL=http://localhost:4000` (or your backend URL).
7. Start development: `npm run dev` (runs frontend on :3000 and backend on :4000).

## Default Admin (testing)

- Email: anshika123@gmail.com
- Password: 12345678

Change these after deployment.

## Project Structure

- `frontend/` – Next.js app (auth, dashboard by role, quiz taking)
- `backend/` – Express API (auth, admin, faculty, student endpoints)
- `backend/database/` – schema.sql and seed script
