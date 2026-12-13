// Request logging middleware.
// Logs one line per finished response: timestamp, method, path, status, duration.
// Example: [2026-12-12T23:41:33.000Z] GET /api/games 200 8ms

function logger(req, res, next) {
  if (process.env.NODE_ENV === 'test') return next();

  const start = Date.now();

  res.on('finish', () => {
    const durationMs = Date.now() - start;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs}ms`,
    );
  });

  next();
}

module.exports = logger;
