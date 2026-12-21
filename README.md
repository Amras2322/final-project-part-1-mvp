# Board Game Play Tracker API

A REST API that records board game plays: who played, with whom, and who won.

Most trackers assume every player has an account and every game ends with one
winner. Real sessions do not work that way. Friends play without an account,
games end in a tie, in a cooperative win, with no winner, or not at all. This
API supports all of those cases.

Built with Node.js, Express, Sequelize, and PostgreSQL, with JWT authentication,
two roles, ownership checks, pagination, search, and filtering.

**Course:** Application Development I: Backend (Rize / OKWU)
**Live API:** https://board-game-tracker-api.onrender.com
**Postman documentation:** _add the public link after publishing_

## Contents

- [Features](#features) · [Technologies](#technologies) · [Data model](#data-model)
- [Quick start](#quick-start) · [Environment variables](#environment-variables)
- [Authentication](#authentication) · [Roles and permissions](#roles-and-permissions)
- [Endpoints](#endpoints) · [Lists, search, and filters](#lists-search-and-filters)
- [Responses and errors](#responses-and-errors) · [Tests](#tests)
- [Postman](#postman) · [Deployment](#deployment) · [Project structure](#project-structure)
- [Future improvements](#future-improvements)

## Features

- Four related resources: users, games, play sessions, and participants.
- Guest players, recorded beside registered players, with no account.
- Zero, one, or many winners per session: ties, cooperative wins, unfinished games.
- JWT authentication with bcrypt password hashing and real logout.
- Two roles, `user` and `admin`, with ownership checks on every write.
- Pagination on every list, plus search and filters on games, plays, and users.
- Relationship routes: the plays of a game, and the plays a user logged.
- One JSON error shape for every failure, with specific messages.
- 173 Jest tests, in-memory database, no local setup needed.

## Technologies

- Node.js 20.17 or newer, Express 5
- Sequelize 6 with SQLite locally and PostgreSQL in production
- `bcrypt` for password hashing, `jsonwebtoken` for tokens
- Jest and Supertest for tests
- Render for hosting

## Data model

| Table | Purpose | Key fields |
|---|---|---|
| `Users` | Accounts | `username`, `display_name`, `password_hash`, `role`, `token_version` |
| `Games` | The game catalogue | `title`, `publisher`, `min_players`, `max_players`, `is_cooperative` |
| `PlaySessions` | One play of one game | `play_date`, `notes`, `location`, `game_id`, `logged_by` |
| `PlayParticipants` | One player in one session | `session_id`, `user_id` or `guest_name`, `score`, `faction`, `is_winner` |

Relationships:

- A game has many play sessions.
- A user logs many play sessions (`logged_by`), and appears in many as a participant.
- A play session has many participants.
- A participant is a user (`user_id`) or a guest (`guest_name`), never both.

Delete rules:

- A game with recorded plays cannot be deleted (`409`).
- A user who logged or played a session cannot be deleted (`409`).
- Deleting a session also deletes its participants.

## Quick start

1. Check the Node.js version. It must be 20.17 or newer.

   ```bash
   node --version
   ```

2. Clone the repository and install packages.

   ```bash
   git clone https://github.com/Amras2322/final-project-part-1-mvp.git
   cd final-project-part-1-mvp
   npm ci
   ```

3. Create the environment file and set a JWT secret.

   ```bash
   cp .env.example .env
   openssl rand -hex 32    # paste the output into JWT_SECRET
   ```

   The server refuses to start without a `JWT_SECRET` of 16 characters or more.

4. Create the database tables.

   ```bash
   npm run setup
   ```

5. Add sample data. This step drops and recreates the tables.

   ```bash
   npm run seed
   ```

6. Start the server.

   ```bash
   npm start
   ```

The API answers on `http://localhost:3000`. Health check: `GET /api/health`.

The seed script creates four accounts. All use the password `BoardGames123`.

| Username | Role |
|---|---|
| `john` | admin |
| `alex`, `sally`, `hannah` | user |

Do not use these accounts, or that password, outside development.

## Environment variables

| Name | Required | Default | Purpose |
|---|---|---|---|
| `PORT` | No | `3000` | HTTP port |
| `NODE_ENV` | No | `development` | Runtime mode |
| `JWT_SECRET` | Yes | none | Token signing key, 16 characters or more |
| `JWT_EXPIRES_IN` | No | `1h` | Token lifetime |
| `BCRYPT_ROUNDS` | No | `10` | Password hashing cost |
| `DB_STORAGE` | No | `./instance/app.db` | SQLite file, used when `DATABASE_URL` is empty |
| `DATABASE_URL` | No | none | PostgreSQL connection string. Turns SQLite off |
| `DB_SSL` | No | `false` | `true` when the database requires SSL |

## Authentication

Tokens are JWTs. The client stores one and sends it as a Bearer token.

**Register** — `POST /api/auth/register`

```json
{ "username": "keegan", "display_name": "Keegan", "password": "BoardGames123" }
```

Returns `201` with the public user. Rules: username 3 to 30 characters, letters,
numbers, `.`, `-`, `_`; password 8 to 72 bytes with at least one letter and one
number. A new account is always the `user` role, and the request cannot set a role.

**Log in** — `POST /api/auth/login`

```json
{ "username": "keegan", "password": "BoardGames123" }
```

Returns `200` with:

```json
{
  "user": { "id": 5, "username": "keegan", "display_name": "Keegan", "role": "user" },
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "Bearer",
  "expires_in": 3600
}
```

A wrong password and an unknown username both return `401 Invalid username or
password`, so the reply cannot confirm which usernames exist.

**Use the token**

```bash
curl http://localhost:3000/api/auth/me -H "Authorization: Bearer <token>"
```

**Token lifetime and failures**

- A token expires after `JWT_EXPIRES_IN`, which defaults to one hour.
- Missing token: `401 Authentication required`.
- Bad token: `401 Invalid token`. Expired: `401 Token expired, log in again`.
- Retired token (after logout or a password change): `401 Token is no longer valid, log in again`.

**Log out** — `POST /api/auth/logout` returns `204` and bumps the account's token
version. Every token issued before the logout stops working at once, on every
device, because the role and version are read from the database on each request.

## Roles and permissions

Two roles: `user` and `admin`. Reads need no token.

| Action | Guest | `user` | `admin` |
|---|---|---|---|
| Read games, sessions, participants | Yes | Yes | Yes |
| Create, update, delete a game | No | No | Yes |
| Log a play session | No | Yes | Yes |
| Update or delete a session you logged | No | Yes | Yes |
| Update or delete any session | No | No | Yes |
| Add, update, delete participants on your session | No | Yes | Yes |
| Add, update, delete participants on any session | No | No | Yes |
| Read your own account | No | Yes | Yes |
| List all accounts | No | No | Yes |
| Update your display name, username, or password | No | Yes | Yes |
| Change a role | No | No | Yes |
| Delete an account | No | No | Yes |

Two rules worth stating plainly:

- A user cannot change `logged_by`. The logger is always the caller, taken from
  the verified token, and the field is rejected in a request body.
- An admin cannot change their own role, which prevents an accidental lockout.

**Example: admin access.** `john` is an admin.

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"john","password":"BoardGames123"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

# 1. Create a game: 201 for an admin, 403 for a normal user.
curl -s -X POST http://localhost:3000/api/games \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Brass: Birmingham","publisher":"Roxley","min_players":2,"max_players":4}'

# 2. Promote another account. Only an admin can do this.
curl -s -X PATCH http://localhost:3000/api/users/2 \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"role":"admin"}'
```

Failure messages: `401 Authentication required` with no token, `403 Requires
role: admin` with the wrong role, `403 You do not have access to this resource`
for someone else's record.

## Endpoints

All paths start with `/api`. "Auth" names who may call the endpoint.

### Auth

| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| POST | `/auth/register` | Public | `username`, `display_name`, `password` | `201` user |
| POST | `/auth/login` | Public | `username`, `password` | `200` user and token |
| GET | `/auth/me` | Any token | — | `200` user |
| POST | `/auth/logout` | Any token | — | `204` |

### Games

Reads are public. Writes need an admin token.

| Method | Path | Auth | Parameters | Success |
|---|---|---|---|---|
| GET | `/games` | Public | `search`, `publisher`, `cooperative`, `players`, `page`, `limit` | `200` paginated list |
| GET | `/games/:id` | Public | — | `200` game |
| GET | `/games/:id/plays` | Public | `page`, `limit` | `200` paginated sessions |
| POST | `/games` | Admin | `title`, `min_players`, `max_players`; optional `publisher`, `is_cooperative` | `201` game |
| PUT | `/games/:id` | Admin | `title`, `min_players`, `max_players` required | `200` game |
| PATCH | `/games/:id` | Admin | Any game field | `200` game |
| DELETE | `/games/:id` | Admin | — | `204`, or `409` if plays exist |

`PUT` replaces the record: an omitted `publisher` becomes `null`, an omitted
`is_cooperative` becomes `false`. `PATCH` changes only the fields you send.

Create example:

```json
{ "title": "Azul", "publisher": "Next Move Games", "min_players": 2, "max_players": 4 }
```

### Play sessions

Reads are public. Logging needs any token. Update and delete need the session
owner or an admin.

| Method | Path | Auth | Parameters | Success |
|---|---|---|---|---|
| GET | `/plays` | Public | `game_id`, `logged_by`, `player_id`, `winner`, `date`, `date_from`, `date_to`, `search`, `page`, `limit` | `200` paginated list |
| GET | `/plays/:id` | Public | — | `200` session with game, logger, participants |
| POST | `/plays` | Any token | `play_date`, `game_id`; optional `notes`, `location` | `201` session |
| PUT | `/plays/:id` | Owner or admin | `play_date`, `game_id` required | `200` session |
| PATCH | `/plays/:id` | Owner or admin | Any session field | `200` session |
| DELETE | `/plays/:id` | Owner or admin | — | `204` with participants |

Create example:

```json
{ "play_date": "2026-12-12", "game_id": 1, "location": "Home", "notes": "Late night game" }
```

`logged_by` is not an accepted field. The server sets it to the caller.

### Participants

Participants belong to a session. Reads are public. Writes need the session
owner or an admin.

| Method | Path | Auth | Parameters | Success |
|---|---|---|---|---|
| GET | `/plays/:id/participants` | Public | `page`, `limit` | `200` paginated list |
| GET | `/plays/:id/participants/:participantId` | Public | — | `200` participant |
| POST | `/plays/:id/participants` | Owner or admin | `user_id` or `guest_name`; optional `score`, `faction`, `is_winner` | `201` participant |
| PUT | `/plays/:id/participants/:participantId` | Owner or admin | `user_id` or `guest_name` required | `200` participant |
| PATCH | `/plays/:id/participants/:participantId` | Owner or admin | Any participant field | `200` participant |
| DELETE | `/plays/:id/participants/:participantId` | Owner or admin | — | `204` |

A participant names a user or a guest, never both. A participant id must belong
to the session in the path, or the API returns `404`.

### Users

Account creation is `POST /api/auth/register`. Reads and updates below need the
account itself or an admin; the list and delete are admin only.

| Method | Path | Auth | Parameters | Success |
|---|---|---|---|---|
| GET | `/users` | Admin | `search`, `role`, `page`, `limit` | `200` paginated list |
| GET | `/users/:id` | Self or admin | — | `200` user |
| GET | `/users/:id/plays` | Public | `page`, `limit` | `200` paginated sessions the user logged |
| PUT | `/users/:id` | Self or admin | `username`, `display_name` required; optional `password`, `role` | `200` user |
| PATCH | `/users/:id` | Self or admin | Any of those fields | `200` user |
| DELETE | `/users/:id` | Admin | — | `204`, or `409` if plays exist |

Clients send a plain `password`; the server hashes it. A password change bumps
`token_version`, so older tokens stop working. Only an admin may send `role`,
and never for their own account.

### Health

| Method | Path | Auth | Success |
|---|---|---|---|
| GET | `/health` | Public | `200` |

## Lists, search, and filters

Every list takes `page` and `limit`. Default page 1 with 20 items; `limit` runs
1 to 100. A bad value returns `400`. Lists answer:

```json
{
  "data": [ { "id": 1, "title": "Catan" } ],
  "pagination": { "page": 1, "limit": 20, "count": 1, "total": 87, "totalPages": 5 }
}
```

| Request | Returns |
|---|---|
| `GET /api/games?search=catan` | Games whose title or publisher contains "catan" |
| `GET /api/games?cooperative=true` | Cooperative games only |
| `GET /api/games?players=5` | Games that support exactly five players |
| `GET /api/games?publisher=Roxley` | Games from one publisher |
| `GET /api/games/3/plays` | Sessions recorded for game 3 |
| `GET /api/plays?game_id=3` | Sessions for one game |
| `GET /api/plays?player_id=2` | Sessions that player 2 took part in |
| `GET /api/plays?winner=false` | Sessions with no winner |
| `GET /api/plays?date=2026-12-05` | Sessions on one day |
| `GET /api/plays?date_from=2026-12-01&date_to=2026-12-31` | Sessions in December |
| `GET /api/plays?search=cafe` | Sessions whose notes or location contain "cafe" |
| `GET /api/users?role=admin&search=keeg` | Admin accounts matching "keeg" (admin token) |
| `GET /api/users/2/plays` | Sessions user 2 logged |

`date` and `date_from`/`date_to` cannot be combined; that returns `400`.

## Responses and errors

Single records are a plain JSON object. `GET /api/plays/:id` includes `game`,
`logger`, and `participants`; `GET /api/games/:id/plays` includes `logger`.

Every failure returns one shape:

```json
{ "error": "Game not found" }
```

| Status | When |
|---|---|
| `200` | Successful read or update |
| `201` | Resource created |
| `204` | Resource deleted |
| `400` | Bad id, bad query value, validation failure, unknown field, bad reference |
| `401` | Missing, invalid, expired, or retired token |
| `403` | Wrong role, or no ownership |
| `404` | Unknown route, or missing record |
| `409` | Duplicate value, or a delete blocked by related records |
| `500` | Database or unexpected error. Details stay in the server log |

Example messages:

```json
{ "error": "Password must contain at least one letter and one number" }
{ "error": "Unknown field(s): logged_by" }
{ "error": "This guest name is already a participant in this session" }
{ "error": "Game has recorded play sessions and cannot be deleted" }
{ "error": "Requires role: admin" }
```

## Tests

```bash
npm test
npm run test:coverage
```

173 tests in six files:

| File | Covers |
|---|---|
| `tests/auth.test.js` | Register, login, token edge cases, logout |
| `tests/authz.test.js` | Roles, ownership, admin override |
| `tests/users.test.js` | Accounts, role changes, deletes |
| `tests/games.test.js` | Game CRUD, search, filters, pagination |
| `tests/plays.test.js` | Sessions and participants, ownership, filters |
| `tests/app.test.js` | Health check, unknown route, malformed JSON |

Tests use an in-memory SQLite database and a test JWT secret, so they never
touch the development database or a local `.env` file. Current coverage: 95% of
statements, 85% of branches.

## Postman

Collection: `postman/board-game-tracker.postman_collection.json`, 56 requests in
seven folders. It covers every endpoint with example requests, saved example
responses, and bearer tokens.

1. Import the collection into Postman.
2. `baseUrl` points at the deployed API. Set it to `http://localhost:3000` to
   run against your machine instead.
3. Run **Auth → Login as admin** first. It stores the token in `{{token}}`.
4. Run **Auth → Login as normal user** to fill `{{userToken}}`, which the 403
   examples use.
5. Run the folders in order. **Cleanup** deletes the game, session, and account
   the run creates, so it can run again.

The collection ran against the deployed API with 56 requests and no failures.

Public documentation: _add the link after publishing_. To publish: open the
collection in Postman, choose **View Documentation**, then **Publish**, and copy
the public link.

## Deployment

The API runs on Render: a Node web service plus PostgreSQL.

### 1. Create the database

1. **New → PostgreSQL**, named `board-game-tracker-db`, database and user `boardgame`.
2. Pick a region and plan, then **Create Database** and wait for **Available**.
3. Copy the **Internal Database URL** from the database page.

### 2. Create the web service

1. **New → Web Service**, then select this repository.
2. Name `board-game-tracker-api`, runtime **Node**, branch `main`, same region.
3. Build command `npm ci`, start command `npm start`.
4. Under **Advanced**, set the health check path to `/api/health`.

### 3. Set the environment variables

On the service, open **Environment** and add:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_SECRET` | a long random value (`openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | `1h` |
| `BCRYPT_ROUNDS` | `10` |
| `DATABASE_URL` | the internal database URL |
| `DB_SSL` | `false`, because the internal connection needs no SSL |

### 4. Check the deploy

The deployed API is at `https://board-game-tracker-api.onrender.com`. Its health
check must answer `{"status":"ok","env":"production"}`.

Free services have no Shell tab, so load sample data from your machine with the
**External** Database URL:

```bash
DATABASE_URL='postgres://...' DB_SSL=true npm run seed
```

Production notes:

- SQLite resets when a Render image resets. PostgreSQL keeps the data.
- `npm run seed` drops and recreates the tables. Run it once, before real data.
- A free PostgreSQL instance expires after about 30 days.
- A free web service sleeps after inactivity; the next request takes up to a minute.
- Every push to `main` redeploys. The server creates missing tables on boot and
  never drops data.

## Project structure

```
final-project-part-1-mvp/
├── scripts/
│   ├── setup.js                Creates the tables
│   └── seed.js                 Drops and reloads sample data
├── src/
│   ├── app.js                  Express app, routes, health check
│   ├── server.js               Startup, database sync, shutdown
│   ├── config/index.js         Environment configuration
│   ├── database/
│   │   ├── index.js            Sequelize connection (SQLite or PostgreSQL)
│   │   └── models/             User, Game, PlaySession, PlayParticipant
│   ├── middleware/
│   │   ├── auth.js             Token checks, roles, ownership
│   │   ├── errorHandler.js     One JSON error shape
│   │   └── logger.js           Request logging
│   ├── routes/
│   │   ├── auth.js             Register, login, me, logout
│   │   ├── games.js            Game CRUD, search, filters, relationships
│   │   ├── plays.js            Session and participant CRUD
│   │   ├── users.js            Accounts, role changes, user plays
│   │   └── helpers.js          Validation and pagination helpers
│   └── utils/token.js          JWT sign and verify
└── tests/                      Jest and Supertest suites
```

## Future improvements

- Add a refresh-token flow, so a short access token can be renewed without
  another login.
- Add rate limiting to the login route to slow password guessing.
- Validate participant counts against a game's `min_players` and `max_players`
  when a session is created.
- Move schema changes from `sequelize.sync()` to migrations.
- Add an admin dashboard for game and user management.
