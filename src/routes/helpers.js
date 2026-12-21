// Shared helpers for the route files.
// Routes throw errors. The central error handler formats them.
// (Express 5 sends rejected async handlers to error middleware automatically.)

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Route params such as /api/games/:id must be positive integers.
function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw httpError(400, 'Invalid id');
  }
  return id;
}

// Query filters such as ?game_id=2 must be positive integers too.
function parseQueryId(value, name) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw httpError(400, `Invalid ${name} filter`);
  }
  return id;
}

// Reject unknown fields, so a typo becomes a 400 instead of a silent no-op.
// It also blocks fields a client may not set, such as "role" at register.
function rejectUnknownFields(body, allowed) {
  const unknown = Object.keys(body || {}).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw httpError(400, `Unknown field(s): ${unknown.join(', ')}`);
  }
}

// Password rules shared by register and account updates.
// bcrypt silently truncates past 72 bytes, so reject that instead of hashing it.
function assertPasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw httpError(400, 'Password must be at least 8 characters');
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw httpError(400, 'Password must be at most 72 bytes');
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    throw httpError(400, 'Password must contain at least one letter and one number');
  }
}

// Trimmed string, or undefined. An empty string counts as missing.
function cleanString(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

// ?page=1&limit=20 — validated here, so SQL never sees junk.
function parsePagination(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  if (!Number.isInteger(page) || page < 1) {
    throw httpError(400, 'Invalid page, use a whole number of 1 or more');
  }

  const limit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw httpError(400, `Invalid limit, use a whole number from 1 to ${MAX_LIMIT}`);
  }

  return { page, limit, offset: (page - 1) * limit };
}

// One response shape for every paginated list.
function paginated(rows, total, { page, limit }) {
  return {
    data: rows,
    pagination: {
      page,
      limit,
      count: rows.length,
      total,
      totalPages: Math.ceil(total / limit) || 0,
    },
  };
}

// Query booleans accept true or false only.
function parseBooleanFilter(value, name) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw httpError(400, `Invalid ${name} filter, use true or false`);
}

// Query dates accept YYYY-MM-DD only.
function parseDateFilter(value, name) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw httpError(400, `Invalid ${name} filter, use YYYY-MM-DD`);
  }
  return value;
}

// Search text must be present. The wildcards are added by the caller.
function parseSearchTerm(value) {
  const text = cleanString(value);
  if (!text) throw httpError(400, 'Search text is required');
  return text;
}

// Never send password_hash or token_version to a client.
function publicUser(user) {
  const values = user.toJSON ? user.toJSON() : { ...user };
  delete values.password_hash;
  delete values.token_version;
  return values;
}

module.exports = {
  httpError,
  parseId,
  parseQueryId,
  rejectUnknownFields,
  assertPasswordStrength,
  parsePagination,
  paginated,
  parseBooleanFilter,
  parseDateFilter,
  parseSearchTerm,
  cleanString,
  publicUser,
};
