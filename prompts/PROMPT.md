# Task: Backend API Enhancement - Route Integration and Final Integration

Complete the backend API enhancement project by integrating all newly developed TDD modules into the main application routes and completing the remaining integration tasks.

## Background

The Magic Book backend has completed Phase 0-10 of the API enhancement project using TDD methodology. All new services, handlers, and middleware have been developed and tested (156 tests passing). The remaining work involves:

1. Registering new routes for all developed handlers
2. Recording search logs in the existing book listing endpoint
3. Enhancing user profile with statistics
4. Applying rate limiting middleware to appropriate endpoints

## Requirements

- [ ] **Route Integration**: Register all new handlers to the Gin router
  - [ ] Add `POST /api/c/auth/wechat-login` for WeChat mini-program login
  - [ ] Add `POST /api/c/auth/refresh` for token refresh
  - [ ] Add `POST /api/c/favorites/check` for batch favorites check
  - [ ] Add `POST /api/c/feedback` for creating feedback
  - [ ] Add `GET /api/c/feedback/book/:id` for getting user's feedback on a book
  - [ ] Add `GET /api/c/feedback/book/:id/stats` for book feedback statistics
  - [ ] Add `POST /api/c/reading/progress` for updating reading progress
  - [ ] Add `GET /api/c/reading/progress/:book_id` for getting reading progress
  - [ ] Add `GET /api/c/reading/history` for reading history
  - [ ] Add `GET /api/c/search/hot` for hot search keywords
  - [ ] Add `GET /api/c/config` for client configuration
  - [ ] Add `GET /api/c/books/:id/audio/:page` for page audio URL

- [ ] **Search Log Recording**: Modify `ListPublishedBooks` to record search keywords
  - [ ] When request contains `keyword` parameter, log to `search_logs` table
  - [ ] Include user_id (if logged in), keyword, result_count, and platform

- [ ] **User Profile Enhancement**: Modify `GetCUserProfile` to include statistics
  - [ ] Integrate `StatsService` to fetch user statistics
  - [ ] Add `stats` field to response with favorites_count, reading_count, completed_count, total_duration, feedback_count

- [ ] **Rate Limiting Application**: Apply rate limit middleware to sensitive endpoints
  - [ ] Login endpoints: 10 requests/minute/IP
  - [ ] Favorites endpoints: 30 requests/minute/user
  - [ ] Feedback endpoints: 10 requests/minute/user
  - [ ] Search endpoints: 60 requests/minute/user

- [x] **Dependency Injection Container**: Create container for handler initialization ✅ COMPLETED
  - [x] Initialize all services with proper dependencies
  - [x] Initialize all handlers with injected services
  - [x] Wire up Redis, DB connections properly
  - Created `internal/container/container.go` with Container struct
  - Created repository implementations: `user.go`, `favorite.go`, `feedback.go`, `reading.go`
  - Verified existing `adapters.go` with CacheAdapter, StatsCacheAdapter, RateLimiterStore, etc.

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

- **Files to Modify**:
  - `internal/routes/routes.go` - Add new route registrations
  - `internal/handlers/c_books.go` - Add search log recording
  - `internal/handlers/c_user.go` - Add stats to profile
  - `internal/container/container.go` (new) - Dependency injection setup

- **Files Already Developed** (reference only):
  - `internal/services/cache.go`, `wechat.go`, `feedback.go`, `reading.go`, `stats.go`
  - `internal/handlers/feedback.go`, `reading.go`, `search.go`, `config.go`, `book_audio.go`
  - `internal/middleware/ratelimit.go`

## Success Criteria

- All 12 new API endpoints are accessible and return expected responses
- Search queries are logged in `search_logs` table when keyword is provided
- User profile endpoint returns stats object with all 5 metrics
- Rate limiting returns 429 status with `X-RateLimit-*` headers when exceeded
- All existing tests (156) continue to pass
- New integration tests pass for route wiring
- Application starts without errors with `make go-dev`
- API documentation (if exists) is updated with new endpoints
