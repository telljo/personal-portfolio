const { createHmac } = require('node:crypto');
const logger = require('firebase-functions/logger');

const CONTACT_TO_EMAIL = 'jtell1997@gmail.com';
const CONTACT_FROM_EMAIL = 'Portfolio Contact <onboarding@resend.dev>';
const MAX_BODY_BYTES = 12 * 1024;
const FIELD_LIMITS = { name: 120, email: 254, message: 1500 };

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildPayload({ name, email, message }) {
  const subject = 'Portfolio enquiry';
  const escapedName = escapeHtml(name);
  const escapedEmail = escapeHtml(email);
  const escapedSubject = escapeHtml(subject);
  const escapedMessage = escapeHtml(message).replaceAll('\n', '<br>');

  return {
    from: CONTACT_FROM_EMAIL,
    to: [CONTACT_TO_EMAIL],
    subject: `Portfolio contact: ${subject}`,
    text: [
      'New message from your portfolio contact form.',
      '',
      `Name: ${name}`,
      `Email: ${email}`,
      `Subject: ${subject}`,
      '',
      message
    ].join('\n'),
    html: `
      <h2>New portfolio contact message</h2>
      <p><strong>Name:</strong> ${escapedName}</p>
      <p><strong>Email:</strong> ${escapedEmail}</p>
      <p><strong>Subject:</strong> ${escapedSubject}</p>
      <hr>
      <p>${escapedMessage}</p>
    `
  };
}

function createContactHandler(reserveAttempt) {
  return async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST') {
      response.set('Allow', 'POST');
      return response.status(405).json({ error: 'Method not allowed.' });
    }
    if (!request.is('application/json')) {
      return response.status(415).json({ error: 'Expected JSON.' });
    }
    if (!Buffer.isBuffer(request.rawBody)) {
      return response.status(400).json({ error: 'Missing request body.' });
    }
    if (request.rawBody.length > MAX_BODY_BYTES) {
      return response.status(413).json({ error: 'Request is too large.' });
    }

    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        (body.website !== undefined && body.website !== '')) {
      return response.status(400).json({ error: 'Invalid enquiry.' });
    }

    const fields = {};
    for (const [field, limit] of Object.entries(FIELD_LIMITS)) {
      const value = body[field];
      if (typeof value !== 'string' || value.length > limit || !value.trim()) {
        return response.status(400).json({ error: 'Invalid or missing field.' });
      }
      fields[field] = value.trim();
    }

    if (/[\r\n\0]/.test(fields.name) || !/^[^\s@\0]+@[^\s@.\0]+(?:\.[^\s@.\0]+)+$/.test(fields.email)) {
      return response.status(400).json({ error: 'Invalid name or email address.' });
    }

    try {
      const key = process.env.RESEND_API_KEY;
      // Use the framework's client address, never a caller-supplied forwarding header.
      const client = createHmac('sha256', key).update('contact-limit:' + (request.ip || 'unknown')).digest('hex');
      const retryAfter = await reserveAttempt(client);
      if (retryAfter) {
        response.set('Retry-After', String(retryAfter));
        return response.status(429).json({ error: 'Too many enquiries. Please try again later.' });
      }

      // Send outside the transaction. A retry of the transaction must never send another email.
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(buildPayload(fields))
      });
      if (!result.ok) {
        logger.error('Resend request failed.', { status: result.status });
        return response.status(502).json({ error: 'Unable to send your message right now.' });
      }
      return response.status(200).json({ ok: true });
    } catch {
      // Fail closed if the limiter or provider is unavailable. Exceptions can contain user data.
      logger.error('Contact submission failed.');
      return response.status(503).json({ error: 'Unable to send your message right now.' });
    }
  };
}

module.exports = { createContactHandler };
