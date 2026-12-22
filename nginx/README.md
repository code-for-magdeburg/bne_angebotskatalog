# nginx

The single entry point of the stack: it publishes `${PORT}` and routes by path to the backend or the frontend.

`Dockerfile` is the official nginx image with the latest Alpine security updates. The configs are not part of the
image; the compose files mount them.

## Configs

| File                  | Used by                  | `/` goes to                                        |
|-----------------------|--------------------------|----------------------------------------------------|
| `conf/nginx.conf`     | `docker-compose.yml`     | `frontend:80` (the built frontend container)       |
| `conf/nginx.dev.conf` | `docker-compose.dev.yml` | `host.docker.internal:5173` (Vite on the host)     |

Both replace the image's `/etc/nginx/nginx.conf`:

| Path            | Upstream                   | Notes                                       |
|-----------------|----------------------------|---------------------------------------------|
| `/api/`         | `backend:8000/api/`        | request bodies capped at 6 MB: images up to 5 MB plus the multipart body around them |
| `/public/`      | `backend:8000/public/`     | uploaded files (FastAPI's static mount)     |
| `/docs`         | `backend:8000/docs`        | Swagger UI, only in dev                     |
| `/redoc`        | `backend:8000/redoc`       | ReDoc, only in dev                          |
| `/openapi.json` | `backend:8000/openapi.json`| needed by both doc pages, only in dev       |
| `/`             | frontend (see above)       | everything else; the SPA handles its routes |

`/health` is not routed; it is reachable inside the compose network only.

The prod config sends security headers with every response: a Content-Security-Policy that allows only the app's own
scripts, images and API, plus `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy`. A script, font or image
from another origin has to be added to the policy first. nginx inherits `add_header` only into locations that set none
themselves. The dev config leaves them out: Vite's HMR and Swagger UI need inline or foreign scripts.

## Rate limits (prod)

Per client address; more requests than that answer 429. The bursts are large because a school class often shares one
address.

| Path              | Per address      | Burst | Why                                                  |
|-------------------|------------------|-------|------------------------------------------------------|
| `/api/search/`    | 2 per second     | 40    | public, and every search reads the whole catalogue   |
| `/api/auth/token` | 30 per minute    | 30    | every call makes the backend call Authentik          |
| other `/api/`     | 20 per second    | 200   | public lists of up to 500 rows                       |

If another proxy (e.g. for TLS) stands in front of this nginx, all visitors seem to come from its address and share one
limit. Tell nginx whom to trust in `conf/nginx.conf`, in the `http` block:

```nginx
set_real_ip_from 10.0.0.5;          # the proxy's address, never 0.0.0.0/0: clients could fake theirs
real_ip_header   X-Forwarded-For;
```

## Proxy headers

The proxy headers (`Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`) are set once at server level. nginx
inherits `proxy_set_header` only into locations that set none themselves, so the dev `/` location, which adds the
WebSocket headers for Vite's HMR, repeats them.

## Dev: Vite on the host

The dev config expects Vite on the host at port 5173, listening on all interfaces:

```bash
cd frontend && npm run dev -- --host 0.0.0.0
```

Open the app through nginx (`http://localhost:${PORT}`), not through Vite's own port, so that `/api` works. HMR runs
over the same port.

## Checks

```bash
# syntax (the upstream names have to resolve, so map them to anything)
docker run --rm --add-host backend:127.0.0.1 --add-host frontend:127.0.0.1 \
  --add-host host.docker.internal:host-gateway \
  -v "$PWD/nginx/conf/nginx.conf:/etc/nginx/nginx.conf:ro" bne_angebotskatalog-nginx nginx -t

# in the running stack (dev: bne_dev_nginx)
docker exec bne_nginx nginx -t
docker exec bne_nginx nginx -s reload
docker logs bne_nginx
```

nginx resolves the upstream host names at startup. If a service is missing (e.g. `frontend` in a compose file without
it), the container exits with `host not found in upstream`.
