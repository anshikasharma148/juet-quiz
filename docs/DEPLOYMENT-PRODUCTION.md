# Production deployment (https://juetquiz.cird.co.in)

## Why "Failed to fetch" / ERR_CONNECTION_REFUSED

The frontend was calling `localhost:4001` because that was baked in at build time. **Fix applied:** the app now uses the **same origin** in the browser: when you open `https://juetquiz.cird.co.in`, API calls go to `https://juetquiz.cird.co.in/api`. You must proxy `/api` to your Node backend.

## 1. Proxy `/api` to the backend

Your backend runs on the same server (e.g. via PM2 on port 4001). A reverse proxy must forward `/api` to it.

### Nginx

Add inside the `server` block for `juetquiz.cird.co.in`:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:4001/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

So a request to `https://juetquiz.cird.co.in/api/auth/login` is sent to `http://127.0.0.1:4001/auth/login` (the trailing slash in `proxy_pass` strips `/api`).

### Caddy

```caddy
juetquiz.cird.co.in {
    handle /api/* {
        reverse_proxy 127.0.0.1:4001
    }
    handle {
        # your Next.js / static frontend
        reverse_proxy ...
    }
}
```

(Adjust so `/api/*` is proxied to the backend and the rest goes to the frontend.)

## 2. Backend environment on the server

In `backend/.env` on the server set:

- `FRONTEND_URL=https://juetquiz.cird.co.in`  
  (so CORS allows the frontend origin)
- `NODE_ENV=production`
- Keep `PORT=4001` (or whatever port PM2 uses)

Restart the backend after changing `.env`.

## 3. Rebuild and redeploy frontend

After pulling the code that uses same-origin `/api`:

```bash
cd frontend
npm run build
# Restart your Next.js process (PM2 or similar)
pm2 restart juetquiz-frontend   # or whatever your app name is
```

No need to set `NEXT_PUBLIC_API_URL` for production: the app will use `https://juetquiz.cird.co.in/api` automatically when opened from that domain.

## 4. Verify

1. Open `https://juetquiz.cird.co.in/login`.
2. In DevTools → Network, try to sign in.
3. Requests should go to `https://juetquiz.cird.co.in/api/auth/login` (not localhost). They should return 200 (or 401 if credentials are wrong), not connection refused.

If you still see connection refused, the proxy is not in place or not reloaded. Restart nginx: `sudo systemctl reload nginx` (or `sudo nginx -s reload`).
