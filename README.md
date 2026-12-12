# Board Game Play Tracker API

A REST API to track board game plays: who played, with whom, and who won.
Supports named guests (players without accounts) and zero, one, or multiple
winners per game — ties, cooperative wins, and unfinished matches included.

**Course:** Application Development I: Backend (Rize / OKWU)
**Assignment:** Final Project Part 1 — MVP

> Status: scaffolding in progress. Sections marked *(placeholder)* fill in
> once the matching step is complete.

## Technologies

- Node.js + Express
- Sequelize ORM + SQLite
- Jest + Supertest (tests)

## Quick start *(placeholder)*

```bash
npm install
npm run setup
npm run seed
npm start
```

## Project structure *(placeholder)*

```
src/
  database/models/   Sequelize models
  routes/            Express routers
  middleware/        Logging and error handling
scripts/             Setup and seed scripts
tests/               Jest + Supertest suites
```

## API endpoints *(placeholder)*

| Resource | Base path |
|----------|-----------|
| Games | `/api/games` |
| Users | `/api/users` |
| Play sessions | `/api/plays` |
| Participants | `/api/plays/:id/participants` |

Full endpoint documentation (methods, bodies, responses) arrives in Step 9.

## Data model *(placeholder)*

Four resources: Users, Games, PlaySessions, PlayParticipants.
See `assignment-docs/PLAN.txt` / `REQUIREMENTS.md` for the schema plan.

## Roadmap

- [ ] Step 1 — Repository scaffold
- [ ] Step 2 — Database models
- [ ] Step 3 — Seed data
- [ ] Step 4 — CRUD endpoints
- [ ] Step 5 — Middleware
- [ ] Step 6 — Error handling
- [ ] Step 7 — Tests
- [ ] Step 9 — Documentation + Postman
