const dns = require('dns');
const dotenv = require('dotenv');
const path = require('path');
const nodemailer = require('nodemailer');

// Some networks expose a flaky IPv6 route to smtp.gmail.com. Node's default
// lookup order is "verbatim" (whatever the OS returns), and nodemailer then
// picks the first address. Prefer IPv4 so connection attempts are reliable.
dns.setDefaultResultOrder('ipv4first');

dotenv.config({ path: path.join(__dirname, '..', '.env'), override: true });

function createMailer() {
  const required = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'RECEIVER_EMAIL'];
  const missing = required.filter(name => !process.env[name] || !process.env[name].trim());
  if (missing.length) {
    const error = new Error(`Missing SMTP configuration: ${missing.join(', ')}`);
    error.code = 'SMTP_CONFIG_MISSING';
    throw error;
  }

  const port = Number(process.env.SMTP_PORT);
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE === 'true'
    : port === 465;

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    // Port 587 requires STARTTLS upgrade before authenticating.
    requireTLS: !secure && port === 587,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS.replace(/\s+/g, '')
    },
    connectionTimeout: 8000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: { minVersion: 'TLSv1.2', servername: process.env.SMTP_HOST }
  });
}

async function verifyMailer() {
  const transporter = createMailer();
  await transporter.verify();
  return true;
}

module.exports = { createMailer, verifyMailer };
