# Board Game Play Tracker API

A REST API to track board game plays: who played, with whom, and who won.
Supports named guests (players without accounts) and zero, one, or multiple
winners per game — ties, cooperative wins, and unfinished matches included.

**Course:** Application Development I: Backend (Rize / OKWU)
**Assignment:** Final Project Part 1 — MVP

## Technologies

- Node.js + Express 5
- Sequelize ORM + SQLite
- Jest + Supertest (tests)
- Postman CLI (collection tests)

## Quick start

Prerequisites: Node.js 20.17 or newer.

1. Clone the repository.
2. Install dependencies: `npm install`
3. Copy the example environment file, then set a JWT secret:

   ```bash
   cp .env.example .env
   openssl rand -hex 32    # paste the output into JWT_SECRET
   ```

   The server refuses to start without a `JWT_SECRET` of 16 characters or more.
4. Create the database tables: `npm run setup`
5. Load the sample data: `npm run seed`
6. Start the server: `npm start`
7. Open `http://localhost:3000/api/games` in a browser or Postman.

> Warning: `npm run seed` drops and recreates all tables. Run it again to reset the sample data.

## Scripts

| Command | Effect |
|---|---|
| `npm run setup` | Create database tables |
| `npm run seed` | Drop tables, recreate them, insert sample data |
| `npm start` | Start the API server on `PORT` (default 3000) |
| `npm test` | Run the Jest test suite (90 tests, in-memory database) |

## Project structure

```
src/
  app.js               Express app: middleware and route mounts
  server.js            Server entry point
  database/models/     Sequelize models and associations
  routes/              Express routers (games, users, plays, helpers)
  middleware/          Request logger and central error handler
scripts/               Setup and seed scripts
tests/                 Jest + Supertest suites
postman/               Postman collection (34 requests)
```

## Data model

Four resources with foreign-key relationships:

| Model | Fields | Rules |
|---|---|---|
| User | `username`, `display_name`, `password_hash`, `role` | Username required and unique. Role is `user` or `admin`. |
| Game | `title`, `publisher`, `min_players`, `max_players`, `is_cooperative` | Title required and unique. Max players must not be below min players. |
| PlaySession | `play_date`, `notes`, `location`, `game_id`, `logged_by` | Date required (`YYYY-MM-DD`). Game and logger must exist. |
| PlayParticipant | `session_id`, `user_id`, `guest_name`, `score`, `faction`, `is_winner` | Exactly one of `user_id` or `guest_name`. One row per player per session. |

Relationships:

- User logs many play sessions (`logged_by`).
- User joins many sessions as a participant.
- Game appears in many play sessions.
- Play session has many participants. Delete cascades to participants.

Seed data holds 4 users, 5 games, 8 play sessions, and 24 participants. It shows guest players, a 71–71 tie, a cooperative win, a cooperative loss, and one unfinished game.

## API conventions

- Base path: `/api`
- All responses use JSON.
- Create returns `201`. Update returns `200`. Delete returns `204` with no body.
- **`PUT` replaces the whole record.** Required fields must be present, and an
  omitted optional field is cleared to `null` or to its default.
- **`PATCH` changes only the fields you send.** Every other field keeps its value.
- Errors use one shape: `{ "error": "message" }`.

| Status | Meaning |
|---|---|
| `400` | Validation failure, malformed JSON, invalid id or filter, bad reference |
| `404` | Missing record or unknown route |
| `409` | Duplicate username or title; the same player twice in one session; delete blocked by recorded plays |
| `500` | Database or unexpected error (details stay server-side) |

## Authentication

JWTs are stateless. The client stores the token and sends it as a Bearer token.

Register:

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"keegan","display_name":"Keegan","password":"BoardGames123"}'
```

Returns `201` with the public user. A new account is always the `user` role; a
client cannot set a role at register.

Log in:

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"keegan","password":"BoardGames123"}'
```

Returns `200` with `token`, `token_type`, `expires_in`, and the user.

Use the token:

```bash
curl http://localhost:3000/api/auth/me -H "Authorization: Bearer <token>"
```

Rules:

- A token expires after `JWT_EXPIRES_IN`, which defaults to one hour.
- Missing token: `401 Authentication required`.
- Bad token: `401 Invalid token`. Expired: `401 Token expired, log in again`.
- A wrong password and an unknown username both return
  `401 Invalid username or password`, so the reply cannot confirm which usernames exist.
- `POST /api/auth/logout` returns `204` and bumps the account's token version.
  Every token issued before the logout stops working at once, on every device.

The seed script creates demo accounts with the password `BoardGames123`:
`john` (admin), `alex`, `sally`, and `hannah`.

Roles are not enforced yet. Step 3 applies them to the resource routes.

## Endpoints

### Games — `/api/games`

| Method | Path | Body / parameters | Success |
|---|---|---|---|
| GET | `/api/games` | — | `200` list of games |
| GET | `/api/games/:id` | — | `200` one game |
| POST | `/api/games` | `title`, `publisher`, `min_players`, `max_players`, `is_cooperative` | `201` created game |
| PUT | `/api/games/:id` | `title`, `min_players`, `max_players` required; `publisher`, `is_cooperative` optional | `200` updated game |
| PATCH | `/api/games/:id` | Any game fields | `200` updated game |
| DELETE | `/api/games/:id` | — | `204` (409 if plays use the game) |

Example create request:

```json
{ "title": "Azul", "publisher": "Next Move Games", "min_players": 2, "max_players": 4 }
```

Example response (`201`):

```json
{ "id": 6, "title": "Azul", "publisher": "Next Move Games", "min_players": 2, "max_players": 4, "is_cooperative": false }
```

### Users — `/api/users`

| Method | Path | Body / parameters | Success |
|---|---|---|---|
| GET | `/api/users` | — | `200` list (no `password_hash`) |
| GET | `/api/users/:id` | — | `200` one user |
| POST | `/api/users` | `username`, `display_name`, `password_hash`, `role` | `201` created user |
| PUT | `/api/users/:id` | `username`, `display_name` required; `role` optional; `password_hash` is kept when omitted | `200` updated user |
| PATCH | `/api/users/:id` | Any user fields | `200` updated user |
| DELETE | `/api/users/:id` | — | `204` (409 if the user has plays) |

Responses never include `password_hash` or `token_version`. Account creation is
usually done through `POST /api/auth/register`, which hashes the password.
`POST /api/users` still accepts a `password_hash` directly; Step 3 restricts it.

### Play sessions — `/api/plays`

| Method | Path | Body / parameters | Success |
|---|---|---|---|
| GET | `/api/plays` | Filters: `game_id`, `logged_by`, `player_id`, `winner`, `date` | `200` list, newest first |
| GET | `/api/plays/:id` | — | `200` session with game, logger, participants |
| POST | `/api/plays` | `play_date`, `notes`, `location`, `game_id`, `logged_by` | `201` created session |
| PUT | `/api/plays/:id` | `play_date`, `game_id` required; `notes`, `location` optional | `200` updated session |
| PATCH | `/api/plays/:id` | Any session fields | `200` updated session |
| DELETE | `/api/plays/:id` | — | `204` (participants delete too) |

Example create request:

```json
{ "play_date": "2026-12-12", "location": "Home", "game_id": 1, "logged_by": 1 }
```

Example response (`201`):

```json
{
  "id": 9,
  "play_date": "2026-12-12",
  "notes": null,
  "location": "Home",
  "game_id": 1,
  "logged_by": 1,
  "game": {
    "id": 1,
    "title": "Catan",
    "publisher": "Catan Studio",
    "min_players": 3,
    "max_players": 4,
    "is_cooperative": false
  },
  "logger": {
    "id": 1,
    "username": "john",
    "display_name": "John",
    "role": "admin"
  },
  "participants": []
}
```

Use `?winner=false` to list sessions with no winner. Use `?winner=true` to list sessions with at least one winner.

### Participants — `/api/plays/:id/participants`

| Method | Path | Body / parameters | Success |
|---|---|---|---|
| GET | `/api/plays/:id/participants` | — | `200` participants of one session |
| GET | `/api/plays/:id/participants/:participantId` | — | `200` one participant (404 when the id belongs to another session) |
| POST | `/api/plays/:id/participants` | `user_id` or `guest_name`, plus `score`, `faction`, `is_winner` | `201` created participant |
| PUT | `/api/plays/:id/participants/:participantId` | `user_id` or `guest_name` required; `score`, `faction`, `is_winner` optional | `200` updated participant |
| PATCH | `/api/plays/:id/participants/:participantId` | Any participant fields | `200` updated participant |
| DELETE | `/api/plays/:id/participants/:participantId` | — | `204` |

## Tests

Run `npm test`. The suite holds 55 tests in 4 files (games, users, plays, app-level errors).
Tests use an in-memory SQLite database. They never touch the dev database.

## Postman

Collection file: `postman/board-game-tracker.postman_collection.json` (34 requests, 6 folders).

Public Postman collection + documentation available [here.](https://documenter.getpostman.com/view/60204166/2sBYPy2BRx)

Run it from the CLI:

```bash
npm run seed
npm start
postman collection run postman/board-game-tracker.postman_collection.json
```

Result: 34 requests, 34 assertions passed, exit code 0.

NOTE: Folder order matters: run the Cleanup folder last. It deletes the test session.


