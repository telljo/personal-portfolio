const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// Keep a single bounded list of accepted attempts. Never store message content.
function reserve(attempts, client, now) {
  const recent = attempts.filter(entry => entry.at > now - DAY);
  const hourly = recent.filter(entry => entry.at > now - 60 * MINUTE);
  const personal = hourly.filter(entry => entry.at > now - 15 * MINUTE && entry.client === client);

  const retryAt = Math.max(
    personal.length >= 3 ? personal[0].at + 15 * MINUTE : 0,
    hourly.length >= 10 ? hourly[0].at + 60 * MINUTE : 0,
    recent.length >= 30 ? recent[0].at + DAY : 0
  );
  if (retryAt > now) return { retryAfter: Math.ceil((retryAt - now) / 1000) };

  return { attempts: [...recent, { client, at: now }], retryAfter: 0 };
}

function createRateLimiter(db, clock = Date.now) {
  if (!db) {
    let attempts = [];
    return client => {
      // Complete the reservation before yielding to another request.
      const result = reserve(attempts, client, clock());
      if (result.attempts) attempts = result.attempts;
      return result.retryAfter;
    };
  }

  const ref = db.doc('portfolioPrivate/contactLimits');
  return client => db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const result = reserve(snapshot.data()?.attempts ?? [], client, clock());
    if (result.attempts) transaction.set(ref, { attempts: result.attempts });
    return result.retryAfter;
  });
}

module.exports = { createRateLimiter };
