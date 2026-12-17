# Backend

FastAPI app with async SQLAlchemy (aiomysql) on MariaDB. Interactive API docs at `/docs` (in the dev stack:
`http://localhost:${PORT}/docs`; the prod nginx doesn't route them).

## Structure

```
backend/
├── app/
│   ├── main.py          # app, routers under /api, /health, /public mount, lifespan (JWKS prefetch)
│   ├── database.py      # lazy engine and session (get_async_session)
│   ├── institutions.py  # SQLAlchemy models; must match database/30_institutions-init.sql
│   ├── models.py        # Pydantic request/response schemas
│   ├── auth.py          # token validation, CurrentUser, Editor, require_redaktion / get_editor
│   ├── images.py        # image uploads: checks, storing, deleting replaced files
│   ├── search.py        # search(query, db): keyword mock behind POST /api/search/, later an LLM
│   ├── routers/         # institution.py, offers.py, agents.py, search.py, auth.py, owned.py, common.py (+ tests/)
│   └── tests/           # tests of the modules above
├── public/              # upload folder, served at /public (dev; prod uses the `uploads` volume)
├── conftest.py          # fixtures for all tests
├── pytest.ini, pyproject.toml
├── requirements.in      # direct dependencies (runtime and tests)
├── requirements.txt     # generated from it: every package pinned, with hashes
├── run.py               # uvicorn, with reload if RELOAD is set (used by the Dockerfile)
└── Dockerfile
```

More: `README-Tests.md` (tests), `README-OAuth2-OIDC.md` (login, roles, uploads).

## Running

In the stack (`docker compose … up`), the container runs `python run.py`: uvicorn on port 8000. The dev compose file
mounts `./backend` and sets `RELOAD`, so changes in `app/` apply without a rebuild. Prod runs the code in the image as
the user `app`, who may only write the `uploads` volume; a code change needs `--build`.

Locally, against a reachable MariaDB:

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
INSTITUTIONS_DB_PASSWORD=… DB_HOST=localhost .venv/bin/python run.py
```

## Dependencies

Edit `requirements.in`, never `requirements.txt`. Generate the latter with [uv](https://docs.astral.sh/uv/) and run the
tests with the result:

```bash
cd backend
.venv/bin/pip install uv
.venv/bin/uv pip compile --universal --python-version 3.11 --generate-hashes \
  --custom-compile-command "see README.md → Dependencies" requirements.in -o requirements.txt
.venv/bin/pip install -r requirements.txt
```

Versions only change when you ask for it: add `--upgrade` for all packages or `--upgrade-package <name>` for one.
Nothing updates them by itself any more, so do that regularly for security fixes.

## Environment

| Variable                   | Default     | Meaning                                         |
|----------------------------|-------------|-------------------------------------------------|
| `INSTITUTIONS_DB_PASSWORD` | — (required)| password of DB user `institutions`; read on the first DB access, so importing the app needs no DB settings |
| `DB_HOST`, `DB_PORT`       | `localhost`, `3306` | compose sets `db`, `3306`              |
| `DB_ECHO`                  | off         | `true`/`1`/`yes` logs all SQL                   |
| `AUTHENTIK_*`              | —           | login, see `README-OAuth2-OIDC.md`; without them write endpoints answer 503 |
| `UPLOAD_DIR`               | `public`    | upload folder, relative to the working directory |
| `RELOAD`                   | off         | `true`/`1`/`yes` restarts on changes in `app/`; only for development |

Database and user are both fixed to `institutions` (`app/database.py`).

## API

All routers are mounted under `/api` (`app/routers/__init__.py` defines prefix and tags):

| Router           | Endpoints                                                  |
|------------------|------------------------------------------------------------|
| `institution.py` | `GET/POST /institutions/`, `GET/PUT/DELETE /institutions/{id}`, `PUT/DELETE /institutions/{id}/logo` |
| `offers.py`      | `GET/POST /offers/` (`?institution_id=`), `GET/PUT/DELETE /offers/{id}`, `PUT/DELETE /offers/{id}/image` |
| `agents.py`      | `GET/POST /agents/` (`?institution_id=`), `GET/PUT/DELETE /agents/{id}`, `PUT/DELETE /agents/{id}/image` |
| `auth.py`        | `GET /auth/config`, `POST /auth/token`, `GET /auth/me`     |
| `search.py`      | `POST /search/` (`{"query": …}` → offers, best first; keyword mock in `app/search.py`, later an LLM) |

Lists take `skip` and `limit` (default 100, at most 500). The entity columns are flat (`agent_id`, `institution_id`, the
`timeframe_*` and `cost_*` columns of an offer). An offer carries its join tables as value lists: `locations`,
`target_groups`, `sdgs`. On `PUT`, a given list replaces the stored one; a missing list leaves it unchanged.

`app/models.py` rejects with 422 what the columns can't hold (texts over 64 KB, integers over 32 bits, `VARCHAR`
lengths), malformed emails, and link values that aren't `http://` or `https://` addresses. A 422 doesn't repeat the
rejected input.

Address and link rows belong to one institution, agent or offer. They are written nested (`address`, `link`) and
returned nested as well as by id (`address_id`, `link_id`). On `PUT`, an omitted `address` / `link` stays, `null`
deletes it, an object updates it in place (`routers/owned.py`). Deleting the owner deletes them.

Images (`logo_url`, `image_url`) are read-only in the JSON bodies. They change only through the `…/logo` and
`…/image` endpoints (multipart, field `file`, PNG/JPEG/WebP up to 5 MB), which also delete the replaced file.
Deleting an institution, offer or agent deletes its image files (`app/images.py`).

Agent reads are public without `phone`; editors of the agent's institution (and the redaktion) also get `phone`.

Conventions:

- Errors are `HTTPException` with `{"detail": …}`. Endpoints run their DB work in
  `async with error_responses(db, "Doing something"):` (`routers/common.py`), which rolls back, logs the details and
  answers the fixed 400 / 500 texts.
- Write endpoints declare their permission as a dependency (`require_redaktion`, `get_editor`) and call
  `editor.ensure_can_edit(institution_id)`.
- The SQL in `database/` owns the schema. The app never creates tables; only the tests do, from the ORM.

## Known issues

None open.
