const express = require('express');
const gamesRouter = require('./routes/games');
const usersRouter = require('./routes/users');
const playsRouter = require('./routes/plays');

const app = express();

// Step 4 needs JSON body parsing. Step 5 adds logging and error middleware.
app.use(express.json());

app.use('/api/games', gamesRouter);
app.use('/api/users', usersRouter);
app.use('/api/plays', playsRouter);

// Placeholder 404. Step 6 replaces this with centralized error handling.
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

module.exports = app;
