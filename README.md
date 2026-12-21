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
| `npm test` | Run the Jest test suite (in-memory database) |
| `npm run test:coverage` | Run the tests and print a coverage report |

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
- Every list is paginated: `?page=1&limit=20`, limit 1 to 100. A list answers
  `{ "data": [...], "pagination": { page, limit, count, total, totalPages } }`.
  Single records answer as a plain object.

| Status | Meaning |
|---|---|
| `400` | Validation failure, malformed JSON, invalid id or filter, bad reference |
| `404` | Missing record or unknown route |
| `409` | Duplicate username or title; the same player twice in one session; delete blocked by recorded plays |
| `500` | Database or unexpected error (details stay server-side) |

List queries:

| Request | Returns |
|---|---|
| `GET /api/games?search=catan` | Games whose title or publisher contains "catan" |
| `GET /api/games?cooperative=true` | Cooperative games only |
| `GET /api/games?players=5` | Games that support exactly five players |
| `GET /api/games/3/plays` | Sessions recorded for game 3 |
| `GET /api/plays?winner=false` | Sessions with no winner |
| `GET /api/plays?date_from=2026-12-01&date_to=2026-12-31` | Sessions in December |
| `GET /api/plays?search=cafe` | Sessions whose notes or location contain "cafe" |
| `GET /api/users?role=admin&search=keeg` | Admin accounts matching "keeg" (admin token) |
| `GET /api/users/2/plays` | Sessions user 2 logged |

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

### Roles and permissions

Two roles exist: `user` and `admin`.

- Reading games, play sessions, and participants needs no token.
- Creating, updating, or deleting a **game** needs an **admin** token.
- Logging a play session needs **any** token, and the logger is always the caller.
  `logged_by` is not an accepted field.
- Updating or deleting a play session needs the **user who logged it**, or an admin.
- Adding, updating, or deleting a **participant** needs the session owner, or an admin.
- Listing all accounts needs an **admin** token. Reading one account needs that account
  or an admin.
- Changing a `role` needs an admin, and an admin cannot change their own role.
- Deleting an account needs an admin.

The role is read from the database on every request. A promoted user's existing
token therefore gains the new rights at once, and a demoted one loses them.

Example: admin access. The seeded account `john` is an admin.

```bash
# 1. Log in as the admin.
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"john","password":"BoardGames123"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

# 2. Create a game. This works for an admin and returns 403 for a normal user.
curl -s -X POST http://localhost:3000/api/games \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Brass: Birmingham","publisher":"Roxley","min_players":2,"max_players":4}'

# 3. Promote another account. Only an admin can do this.
curl -s -X PATCH http://localhost:3000/api/users/2 \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"role":"admin"}'
```

A write without a token returns `401 Authentication required`. The wrong role
returns `403 Requires role: admin`. Someone else's record returns
`403 You do not have access to this resource`.

## Endpoints

### Games — `/api/games`

Reads are public. Writes need an admin token.

| Method | Path | Body / parameters | Success |
|---|---|---|---|
| GET | `/api/games` | `search`, `publisher`, `cooperative`, `players`, `page`, `limit` | `200` paginated games |
| GET | `/api/games/:id` | — | `200` one game |
| GET | `/api/games/:id/plays` | `page`, `limit` | `200` paginated sessions for one game |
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

Account creation is `POST /api/auth/register`. Every route here needs a token:
the account itself or an admin, except the list and delete, which are admin only.

| Method | Path | Body / parameters | Success |
|---|---|---|---|
| GET | `/api/users` | `search`, `role`, `page`, `limit` | `200` paginated list (no `password_hash`) |
| GET | `/api/users/:id` | — | `200` one user |
| GET | `/api/users/:id/plays` | `page`, `limit` | `200` paginated sessions that user logged |
| PUT | `/api/users/:id` | `username`, `display_name` required; `password` and `role` optional | `200` updated user |
| PATCH | `/api/users/:id` | Any user fields | `200` updated user |
| DELETE | `/api/users/:id` | — | `204` (409 if the user has plays) |

Responses never include `password_hash` or `token_version`. Clients send a plain
`password`; the server hashes it. A password change bumps `token_version`, so
tokens issued before the change stop working.

### Play sessions — `/api/plays`

Reads are public. Writes need a token, and a session is managed by the user who
logged it, or by an admin.

| Method | Path | Body / parameters | Success |
|---|---|---|---|
| GET | `/api/plays` | `game_id`, `logged_by`, `player_id`, `winner`, `date`, `date_from`, `date_to`, `search`, `page`, `limit` | `200` paginated list, newest first |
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

Reads are public. Writes need the session owner or an admin.

| Method | Path | Body / parameters | Success |
|---|---|---|---|
| GET | `/api/plays/:id/participants` | `page`, `limit` | `200` paginated participants of one session |
| GET | `/api/plays/:id/participants/:participantId` | — | `200` one participant (404 when the id belongs to another session) |
| POST | `/api/plays/:id/participants` | `user_id` or `guest_name`, plus `score`, `faction`, `is_winner` | `201` created participant |
| PUT | `/api/plays/:id/participants/:participantId` | `user_id` or `guest_name` required; `score`, `faction`, `is_winner` optional | `200` updated participant |
| PATCH | `/api/plays/:id/participants/:participantId` | Any participant fields | `200` updated participant |
| DELETE | `/api/plays/:id/participants/:participantId` | — | `204` |

## Tests

Run `npm test`. The suite holds 173 tests in 6 files:

| File | Covers |
|---|---|
| `tests/auth.test.js` | Register, login, token edge cases, logout |
| `tests/authz.test.js` | Roles, ownership, admin override |
| `tests/users.test.js` | Accounts, role changes, deletes |
| `tests/games.test.js` | Game CRUD, search, filters, pagination |
| `tests/plays.test.js` | Sessions and participants, ownership, filters |
| `tests/app.test.js` | Health check, unknown route, malformed JSON |

Tests use an in-memory SQLite database and a test JWT secret. They never touch
the development database or a local `.env` file.

`npm run test:coverage` prints the coverage report. Current state: 95% of
statements and 85% of branches.

## Postman

Collection file: `postman/board-game-tracker.postman_collection.json` (39 requests, 6 folders).

Public Postman collection + documentation available [here.](https://documenter.getpostman.com/view/60204166/2sBYPy2BRx)

Run it from the CLI:

```bash
npm run seed
npm start
postman collection run postman/board-game-tracker.postman_collection.json
```

Result: 34 requests, 34 assertions passed, exit code 0.

NOTE: Folder order matters: run the Cleanup folder last. It deletes the test session.

## Deployment

The API runs on Render: a Node web service plus a PostgreSQL database. Both are
created in the Render dashboard.

### 1. Create the database

1. In the dashboard, choose **New → PostgreSQL**.
2. Name it `board-game-tracker-db`. Set the database name and user to `boardgame`.
3. Pick the region closest to you. Pick the plan you want.
4. Click **Create Database** and wait for the status to read **Available**.
5. Open the database and copy the **Internal Database URL**. Keep it for step 3.

### 2. Create the web service

1. Choose **New → Web Service**, then select this repository.
2. Name it `board-game-tracker-api`. Runtime **Node**. Branch `main`.
3. Set the region to match the database. Set the plan you want.
4. Build command: `npm ci`. Start command: `npm start`.
5. Under **Advanced**, set the health check path to `/api/health`.
6. Click **Create Web Service**. The first deploy starts at once.

### 3. Set the environment variables

Open the service, then **Environment**. Add each row, then save. Render redeploys.

- `NODE_ENV` = `production`
- `JWT_SECRET` = a long random value, at least 16 characters
  (`openssl rand -hex 32` prints one)
- `JWT_EXPIRES_IN` = `1h`
- `BCRYPT_ROUNDS` = `10`
- `DATABASE_URL` = the internal database URL from step 1
- `DB_SSL` = `false`, because the internal connection needs no SSL

The database page also has an **Add from database** shortcut that fills
`DATABASE_URL` for you.

### 4. Check the deploy

1. Wait for the log to show `Server listening on port 3000 (production)`.
2. Open `https://<your-service>.onrender.com/api/health`. It must answer
   `{"status":"ok","env":"production"}`.
3. Open the service's **Shell** tab and load sample data once:

   ```bash
   npm run seed
   ```

### Production notes

- SQLite resets whenever a Render image resets. PostgreSQL keeps the data.
- `npm run seed` drops and recreates the tables. Run it once, before real data.
- A free PostgreSQL instance expires after about 30 days. Use a paid plan for
  long-term storage.
- A free web service sleeps after inactivity, so the next request takes up to a
  minute. Warm it before a demo.
- Every push to `main` redeploys. The server creates missing tables on boot and
  never drops data.
