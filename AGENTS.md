# MAGIC BOOK - PROJECT KNOWLEDGE BASE

**Generated:** 2026-01-19
**Commit:** cf0c3ff
**Branch:** main

## OVERVIEW

AI-driven children's picture book platform. Monorepo: Go API + React H5/Admin + WeChat Miniprogram. Helm-deployed to K8s (test/uat/prd).

## STRUCTURE

```
magic-book/
├── services/
│   ├── api/          # Go backend (Gin + GORM + JWT) - port 8080
│   ├── h5/           # User frontend (React 19 + Vite) - port 3000
│   ├── admin/        # Admin dashboard (React 19 + Vite) - port 3001
│   └── check/        # Health check utility
├── app/              # WeChat Miniprogram (TDesign) - UNDOCUMENTED IN CLAUDE.md
├── helm/magic-book/  # Helm chart (test/uat/prd environments)
├── scripts/          # Layered build system, deployment scripts
├── plugins/tunnel/   # AI tunneling service
└── justfile          # PRIMARY command runner (NOT Makefile)
```

## WHERE TO LOOK

| Task | Location | Notes |
|------|----------|-------|
| Add API endpoint | `services/api/internal/handlers/` | Use struct-based pattern, register in `routes/routes.go` |
| Add React page (H5) | `services/h5/src/pages/` | Uses react-router v7 |
| Add React page (Admin) | `services/admin/pages/` | Manual state routing, NO deep-linking |
| Add miniprogram page | `app/pages/` | Register in `app.json`, use subpackages for non-core |
| Shared types (frontend) | `services/*/src/types.ts` | DUPLICATED, not shared package |
| API client | `services/*/src/api/client.ts` | Class-based fetch wrapper with JWT |
| Database models | `services/api/internal/db/models.go` | GORM models |
| Deployment config | `helm/magic-book/values-{env}.yaml` | test/uat/prd |
| Build scripts | `scripts/layered_build.sh` | Content-hash Docker layers |

## CONVENTIONS

### Documentation Discrepancies (CRITICAL)
- `CLAUDE.md` references `core/` shared library → **DOES NOT EXIST**. Code duplicated in each frontend's `src/`.
- `CLAUDE.md` says use `Makefile` → **Use `justfile` instead** (`just --list`)
- `CLAUDE.md` doesn't mention `app/` miniprogram → It's production-ready

### Command Runner
```bash
just --list              # See all commands
just deploy test         # Deploy to test env
just build api test      # Build API for test
just release prod        # Full CI: build + push + deploy
```

### Layered Docker Build
- Uses content-hash tags: `{version}-{env}-{date}-{hash:8}`
- Intermediate layers pushed to registry for cache reuse
- Config: `scripts/layered_build.sh`, `scripts/get_image_tag.sh`

### Frontend Code Sharing
- **Ghost Core Pattern**: `services/h5/src/core.ts` and `services/admin/src/core.ts` re-export duplicated logic
- Update BOTH when changing shared types/API

### Go Backend Patterns
- **DI Container**: `internal/container/container.go` wires Repo → Service → Handler
- **Two Handler Styles**: Legacy (functional) + Modern (struct-based) coexist
- **Transitioning**: New code should use struct-based handlers

### Local Development
- Use local middleware (NOT docker-compose)
- MySQL: `root:root123@localhost:3306/magicbook`
- Redis: `localhost:6379` (no password)
- MinIO: `localhost:9000` (minioadmin/minioadmin123)

## ANTI-PATTERNS (THIS PROJECT)

| DO NOT | WHY |
|--------|-----|
| Use docker-compose for middleware | Local instances exist |
| Expose GenAI keys in frontend | Proxy via `/api/genai/` |
| Import from `core/` package | Doesn't exist - use local `./core.ts` |
| Use Makefile for deployment | Use `justfile` |
| Add routes to legacy `RegisterRoutes` | Use `RegisterRoutesWithContainer` |
| Bookmark admin pages (deep-link) | Manual routing doesn't support it |

## UNIQUE STYLES

### Comments
- **All comments in Chinese** (项目规定)

### API Responses
- Success: `{ "data": ... }`
- Error: `{ "error": "message" }` with appropriate HTTP status

### JWT Strategy
- Admin: 24h expiry, `users` table
- C-User: 7d expiry, `c_users` table, `type: "c_user"` claim

### Helm Environments

| Env | Namespace | Ingress | Registry |
|-----|-----------|---------|----------|
| test | yuni-ai-test | traefik | Public Aliyun |
| uat | yuni-magic-uat | alb | VPC Internal |
| prd | yuni-magic-prd | alb | VPC Internal |

## COMMANDS

```bash
# Development
just go-dev              # API at :8080
just front-dev           # H5 at :3000
just admin-dev           # Admin at :3001

# Build & Deploy
just build <service> <env>    # api/h5/admin + test/uat/prd
just deploy <env>             # Helm upgrade
just release <env>            # Full pipeline

# Database
mysql -h127.0.0.1 -uroot -proot123 -e "CREATE DATABASE IF NOT EXISTS magicbook"
```

## NOTES

- **No test coverage found** - grep for `_test.go` and Jest configs returned minimal results
- **Admin routing quirk**: Uses `currentPage` state, not react-router. Pages can't be bookmarked.
- **Miniprogram mock mode**: Toggle in `app/config.js` for local dev without backend
- **Pre-existing tech debt**: 3 TODOs in source (AI providers, error handling)
