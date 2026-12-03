const { sendContactEmail, cleanText } = require('../../backend/controllers/contactController');
const { isAllowedOrigin, isPrivateHostname } = require('../../backend/config/origin');

// Netlify function entry point for POST /api/contact (proxied by netlify.toml).
// Localhost + private/LAN origins are allowed by backend/config/origin.js.
const submissions = new Map();
const rateLimitWindow = 15 * 60 * 1000;
const rateLimitMax = 5;

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json'
  };
}

function isLocalHostHeader(hostHeader) {
  if (!hostHeader) return false;
  let host = hostHeader.trim().toLowerCase();
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    host = end === -1 ? host.slice(1) : host.slice(1, end);
  } else {
    host = host.split(':')[0];
  }
  return isPrivateHostname(host);
}

// In local development, route the request through the Express backend so
// http://localhost:8888 and http://localhost:3001 use the same mailer (and the
// same retry logic). Falls back to sending directly if the backend is down.
async function forwardToBackend(event, origin) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const body = event.isBase64Encoded
      ? Buffer.from(event.body || '', 'base64').toString('utf8')
      : (event.body || '');
    const response = await fetch(
      `http://127.0.0.1:${process.env.CONTACT_BACKEND_PORT || 3001}/api/contact`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(origin ? { Origin: origin } : {})
        },
        body,
        signal: controller.signal
      }
    );
    return {
      statusCode: response.status,
      headers: corsHeaders(origin),
      body: await response.text()
    };
  } finally {
    clearTimeout(timer);
  }
}

exports.handler = async event => {
  const origin = event.headers?.origin || '';
  const headers = corsHeaders(origin);

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ success: false, message: 'Method not allowed.' }) };
  }
  if (!isAllowedOrigin(origin)) {
    return { statusCode: 403, headers, body: JSON.stringify({ success: false, message: 'Request origin is not allowed.' }) };
  }

  if (isLocalHostHeader(event.headers?.host)) {
    try {
      return await forwardToBackend(event, origin);
    } catch (error) {
      console.warn('Local backend unavailable, sending directly:', error.message);
    }
  }

  const ip = event.headers['x-nf-client-connection-ip'] || event.headers['client-ip'] || origin || 'unknown';
  const now = Date.now();
  const record = submissions.get(ip) || { count: 0, resetAt: now + rateLimitWindow };

  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + rateLimitWindow;
  }
  record.count += 1;
  submissions.set(ip, record);

  if (record.count > rateLimitMax) {
    return {
      statusCode: 429,
      headers,
      body: JSON.stringify({ success: false, message: 'Too many messages. Please try again later.' })
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ success: false, message: 'Invalid request data.' }) };
  }

  const name = cleanText(body.name, 100);
  const email = cleanText(body.email, 254).toLowerCase();
  const message = cleanText(body.message, 5000);

  if (name.length < 2) {
    return { statusCode: 400, headers, body: JSON.stringify({ success: false, message: 'Please enter a valid name.' }) };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email)) {
    return { statusCode: 400, headers, body: JSON.stringify({ success: false, message: 'Please enter a valid email address.' }) };
  }
  if (message.length < 10) {
    return { statusCode: 400, headers, body: JSON.stringify({ success: false, message: 'Please enter a message with at least 10 characters.' }) };
  }

  try {
    await sendContactEmail({ name, email, message });
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ success: true, message: 'Message sent successfully! I will get back to you soon.' })
    };
  } catch (error) {
    console.error('SMTP send failed:', error.code || error.name, '-', error.message);
    if (error.code === 'SMTP_CONFIG_MISSING') {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ success: false, message: 'The contact form is not configured yet. Please add the SMTP environment variables.' })
      };
    }
    if (error.code === 'EAUTH') {
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({ success: false, message: 'Email login failed. Check the SMTP user and app password.' })
      };
    }
    return {
      statusCode: 502,
      headers,
      body: JSON.stringify({ success: false, message: 'Unable to send your message right now. Please try again later.' })
    };
  }
};
