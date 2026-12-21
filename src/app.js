const express = require('express');
const { config } = require('./config');
const logger = require('./middleware/logger');
const errorHandler = require('./middleware/errorHandler');
const authRouter = require('./routes/auth');
const gamesRouter = require('./routes/games');
const usersRouter = require('./routes/users');
const playsRouter = require('./routes/plays');

const app = express();

// Middleware order matters: log first, then parse bodies, then routes.
app.use(logger);
app.use(express.json());

// Health check for Render. It answers before the database is touched, so a
// redeploy can report "up" while the connection pool warms.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', env: config.env });
});

app.use('/api/auth', authRouter);
app.use('/api/games', gamesRouter);
app.use('/api/users', usersRouter);
app.use('/api/plays', playsRouter);

// Unknown routes become a 404 error, formatted by the error handler below.
app.use((req, res, next) => {
  const error = new Error('Route not found');
  error.status = 404;
  next(error);
});

// I'll expand on this later. It already catches body-parser
// and any uncaught route errors, so clients always get JSON.
app.use(errorHandler);

module.exports = app;
