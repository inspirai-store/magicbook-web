# API SERVICE KNOWLEDGE BASE (GO BACKEND)

## OVERVIEW
Go 1.23 Gin backend using GORM, DI container pattern, and dual-track auth system.

## STRUCTURE
```
services/api/
├── cmd/api/main.go          # Entry point
├── internal/
│   ├── container/           # DI Container wiring (Repo -> Service -> Handler)
│   ├── handlers/            # Web handlers (Legacy functional vs Modern struct)
│   ├── services/            # Business logic layer
│   ├── repository/          # GORM-based data access
│   ├── worker/              # Background workers (Task, Batch, Import)
│   ├── middleware/          # Auth (Auth/CAuth) and logging
│   ├── routes/              # Route registration (Legacy vs Container-based)
│   └── db/                  # GORM models and initialization
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Wiring new logic | `internal/container/container.go` | Register Repo, Service, and Handler |
| Modern Handlers | `internal/handlers/*.go` | Look for `ReadingHandler` style structs |
| Legacy Handlers | `internal/handlers/*.go` | Look for `Login(cfg)` style functions |
| Admin Auth | `internal/middleware/auth.go` | `middleware.Auth()` for `users` table |
| Client Auth | `internal/middleware/auth.go` | `middleware.CAuth()` for `c_users` table |
| Background Jobs | `internal/worker/` | TaskWorker, BatchWorker, ImportWorker |

## CONVENTIONS
- **Modern Handler Style**: New features MUST use struct-based handlers.
  ```go
  func (h *ReadingHandler) UpdateProgress(c *gin.Context) { ... }
  ```
- **DI Pattern**: Flow must be `Repository` -> `Service` -> `Handler`. Wire them in `internal/container/`.
- **Route Registration**: 
  - Modern: Add to `RegisterRoutesWithContainer` in `internal/routes/routes.go`.
  - Legacy: Found in `RegisterRoutes`. Do not add new routes here.
- **Comments**: 所有注释必须使用中文 (Project Standard).
- **Error Handling**: Return `{ "error": "message" }` with appropriate HTTP status codes.

## ANTI-PATTERNS
- **No Direct DB Access**: Handlers must never call GORM directly; use Services/Repositories.
- **No Functional Handlers**: Avoid `func X(cfg) gin.HandlerFunc` for new code.
- **Bypassing DI**: Do not manually instantiate services in handlers; use the container.
- **Mixing Auth**: Don't use `Auth()` for client-facing app endpoints (use `CAuth()`).
- **Global Config**: Avoid passing `*config.Config` deep into logic; inject specific dependencies via DI.
