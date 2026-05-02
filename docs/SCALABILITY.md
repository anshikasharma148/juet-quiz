# JUET Quiz Portal – Scalability & Load

This doc covers making the portal handle **~3000 registered users** and **1500–2000 concurrent users** (e.g. multiple batches taking quizzes at once).

## Current optimizations (in codebase)

- **DB connection pool**: 50 connections by default (configurable via `DB_POOL_SIZE`), queue limit 200 (`DB_QUEUE_LIMIT`). Enough for hundreds of concurrent requests without exhausting MySQL.
- **Rate limits**: General API 15,000 requests per 15 min per IP; login/register 500 per 15 min per IP. Tuned so a lab (one IP) with hundreds of students can use the app and log in without being blocked. Overridable via `RATE_LIMIT_MAX_PER_IP` and `RATE_LIMIT_AUTH_MAX`.
- **Indexes**: See `backend/database/migration-indexes-performance.sql`. Run this migration so heavy queries (published quizzes, pending users, attempt lookups) use indexes.

## Will it bear the load?

- **With the above changes and sensible deployment**: Yes, for the target scale. The app is stateless (JWT in cookies), DB and rate limits are tuned, and indexes avoid full table scans on hot paths.
- **Smoothness** depends on server resources, MySQL tuning, and network. Recommendations below.

## Deployment checklist (production)

1. **Run the performance migration**
   ```bash
   mysql -u ... -p juetquiz < backend/database/migration-indexes-performance.sql
   ```

2. **MySQL server**
   - Set `max_connections` ≥ 150 (e.g. 200) so the app pool (50) and other clients can connect.
   - Put DB on a machine with enough RAM; InnoDB buffer pool ~1–2 GB helps for 3k users and quiz data.

3. **Backend (Node)**
   - Use **PM2** (or similar) in **cluster mode** so you use all CPU cores, e.g. `pm2 start dist/index.js -i max --name juetquiz-api`.
   - Set `NODE_ENV=production`.
   - Optionally set env vars:
     - `DB_POOL_SIZE=50` (or 80–100 if DB has enough `max_connections`)
     - `RATE_LIMIT_MAX_PER_IP=15000`
     - `RATE_LIMIT_AUTH_MAX=500`

4. **Reverse proxy (nginx recommended)**
   - Put nginx in front of the Node app; proxy to Node (e.g. one port per PM2 instance or a single Node port if using one process).
   - Enable **gzip** for API JSON.
   - For frontend static assets (if served by same server), set cache headers so browsers cache JS/CSS.

5. **Frontend**
   - Build: `npm run build` (Next.js). Serve via same nginx or a CDN for static assets.
   - Avoid aggressive polling; the current app only uses a timer in the attempt page, which is fine.

## Optional (for even higher load or smoother peaks)

- **Redis** for rate limiting by user ID (instead of only by IP) so one busy IP doesn’t block others.
- **Redis or in-memory cache** for rarely changing data (e.g. list of published quiz titles) with short TTL (e.g. 30–60 s) to cut DB load during exam start.
- **BCrypt**: Login uses bcrypt with 12 rounds. If login is slow under load, consider 10 rounds (still strong, faster). Change only in auth route after testing.

## Load testing

Before going live with 1500+ users, run a load test from a separate machine:

- **k6** or **Artillery**: Simulate 500–2000 virtual users logging in, opening available quizzes, starting an attempt, and submitting.
- Ramp up over 2–5 minutes to mimic exam start.
- Watch: Node CPU, MySQL connections and slow query log, response times (p50, p95), and 5xx rate.

If you see connection timeouts or “Too many requests”, increase `DB_POOL_SIZE` / MySQL `max_connections` or `RATE_LIMIT_*` as needed and re-test.

## Summary

- The app is **tuned in code** (pool, rate limits, indexes) for your target scale.
- To **bear the load** and stay **smooth**, run the performance migration, give MySQL enough connections and RAM, run Node with PM2 cluster, and put nginx in front. Optionally add Redis and caching for extra headroom.
