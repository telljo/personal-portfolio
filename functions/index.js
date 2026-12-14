const { onRequest } = require('firebase-functions/v2/https');
const { createContactHandler } = require('./contact');
const { createRateLimiter } = require('./rate-limit');

function getLimitStore() {
  const store = process.env.CONTACT_RATE_LIMIT_STORE ?? 'memory';
  if (store === 'memory') return;
  if (store !== 'firestore') throw new Error('Invalid CONTACT_RATE_LIMIT_STORE.');
  if (process.env.FUNCTIONS_EMULATOR === 'true' && !process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Start the Firestore emulator or use the memory rate limiter.');
  }

  const { initializeApp } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  return getFirestore(initializeApp());
}

exports.sendContactEmail = onRequest(
  {
    region: 'asia-southeast2',
    secrets: ['RESEND_API_KEY'],
    maxInstances: 1,
    concurrency: 10,
    timeoutSeconds: 20
  },
  createContactHandler(createRateLimiter(getLimitStore()))
);
