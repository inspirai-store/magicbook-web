# Task: Backend API Enhancement - Route Integration and Final Integration

Complete the backend API enhancement project by integrating all newly developed TDD modules into the main application routes and completing the remaining integration tasks.

## Background

The Magic Book backend has completed Phase 0-10 of the API enhancement project using TDD methodology. All new services, handlers, and middleware have been developed and tested (156 tests passing). The remaining work involves:

1. Registering new routes for all developed handlers
2. Recording search logs in the existing book listing endpoint
3. Enhancing user profile with statistics
4. Applying rate limiting middleware to appropriate endpoints

## Requirements

- [x] **Route Integration**: Register all new handlers to the Gin router ✅ COMPLETED
  - [x] Add `POST /api/c/auth/wechat-login` for WeChat mini-program login
  - [x] Add `POST /api/c/auth/refresh` for token refresh
  - [x] Add `POST /api/c/favorites/check` for batch favorites check
  - [x] Add `POST /api/c/feedback` for creating feedback
  - [x] Add `GET /api/c/feedback/book/:id` for getting user's feedback on a book
  - [x] Add `GET /api/c/feedback/book/:id/stats` for book feedback statistics
  - [x] Add `POST /api/c/reading/progress` for updating reading progress
  - [x] Add `GET /api/c/reading/progress/:book_id` for getting reading progress
  - [x] Add `GET /api/c/reading/history` for reading history
  - [x] Add `GET /api/c/search/hot` for hot search keywords
  - [x] Add `GET /api/c/config` for client configuration
  - [x] Add `GET /api/c/books/:id/audio/:page` for page audio URL
  - Created `RegisterRoutesWithContainer()` function in `internal/routes/routes.go`
  - All 12 new API endpoints registered with proper handlers and rate limiting middleware

- [x] **Rate Limiting Application**: Apply rate limit middleware to sensitive endpoints ✅ COMPLETED
  - [x] Login endpoints: 10 requests/minute/IP (applied to `/wechat-login`)
  - [x] Favorites endpoints: 30 requests/minute/user (applied to `POST /favorites`)
  - [x] Feedback endpoints: 10 requests/minute/user (applied to `POST /feedback`)
  - [x] Search endpoints: 60 requests/minute/user (applied to `/search/hot`)
  - Rate limiters are initialized in Container and applied as middleware

- [x] **Dependency Injection Container**: Create container for handler initialization ✅ COMPLETED
  - [x] Initialize all services with proper dependencies
  - [x] Initialize all handlers with injected services
  - [x] Wire up Redis, DB connections properly
  - Created `internal/container/container.go` with Container struct
  - Created repository adapters in `internal/repository/adapters.go`:
    - CacheAdapter, StatsCacheAdapter, RateLimiterStore
    - SearchLogRepository, StatsRepository, BookAudioService
  - Created repository implementations: `user.go`, `favorite.go`, `feedback.go`, `reading.go`

- [x] **Search Log Recording**: Modify `ListPublishedBooks` to record search keywords ✅ COMPLETED
  - [x] When request contains `keyword` parameter, log to `search_logs` table
  - [x] Include user_id (if logged in), keyword, result_count, and platform
  - Created `internal/handlers/book_list.go` with `BookListHandler`
  - Search logs are recorded asynchronously to avoid blocking the response
  - Updated routes to use `c.BookListHandler.ListPublishedBooks`

- [x] **User Profile Enhancement**: Modify `GetCUserProfile` to include statistics ✅ COMPLETED
  - [x] Integrate `StatsService` to fetch user statistics
  - [x] Add `stats` field to response with favorites_count, reading_count, completed_count, total_duration, feedback_count
  - Created `internal/handlers/profile.go` with `ProfileHandler`
  - Created `internal/repository/user.go` with `UserProfileAdapter`
  - Updated routes to use `c.ProfileHandler.GetProfile`

## Technical Specifications

- **Framework**: Go 1.23 + Gin + GORM
- **Authentication**: JWT (7 days for C-users, 24 hours for admin)
- **Caching**: Redis with cache-aside pattern
- **Rate Limiting**: Redis-based sliding window algorithm
- **Error Codes**:
  - 10001: WeChat login failed (invalid code)
  - 10002: Token expired
  - 10003: Token refresh window not reached
  - 20001: Book not found
  - 30001: Already favorited (idempotent success)
  - 40001: Already submitted feedback
  - 50001: Rate limit exceeded

- **Files Modified**:
  - `internal/routes/routes.go` - Updated route registrations to use new handlers
  - `internal/container/container.go` - Added BookListHandler and ProfileHandler initialization
  - `cmd/api/main.go` - Uses RegisterRoutesWithContainer with dependency injection

- **Files Created**:
  - `internal/handlers/book_list.go` - BookListHandler with search log recording
  - `internal/handlers/profile.go` - ProfileHandler with statistics integration

- **Files Already Developed** (reference only):
  - `internal/services/cache.go`, `wechat.go`, `feedback.go`, `reading.go`, `stats.go`
  - `internal/handlers/feedback.go`, `reading.go`, `search.go`, `config.go`, `book_audio.go`
  - `internal/middleware/ratelimit.go`

## Success Criteria

- [x] All 12 new API endpoints are accessible and return expected responses
- [x] Search queries are logged in `search_logs` table when keyword is provided
- [x] User profile endpoint returns stats object with all 5 metrics
- [x] Rate limiting returns 429 status with `X-RateLimit-*` headers when exceeded
- [x] All existing tests continue to pass (verified: all internal tests pass)
- [x] Application compiles without errors
- [ ] Application starts without errors with `make go-dev` (manual verification needed)
- [x] API documentation updated with new endpoints ✅
  - Added `/api/c/feedback/book/:id/stats` to route table and section 6.3
  - Added `/api/c/reading/progress/:book_id` to route table and section 7.2

## Implementation Summary

### Search Log Recording
The `BookListHandler` in `internal/handlers/book_list.go` handles search log recording:
- Records search logs asynchronously when `keyword` parameter is present
- Includes user_id (optional, nil if not logged in), keyword, result_count, and platform
- Platform defaults to "h5" if not specified

### User Profile with Statistics
The `ProfileHandler` in `internal/handlers/profile.go` enhances user profile:
- Returns `ProfileWithStatsResponse` with user info and statistics
- Statistics include: favorites_count, reading_count, completed_count, total_duration, feedback_count
- Uses `StatsService` with Redis caching for performance

### Container Updates
The `Container` now includes:
- `BookListHandler` - initialized with SearchLogRepository and config
- `ProfileHandler` - initialized with StatsService and UserProfileAdapter
