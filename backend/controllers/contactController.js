const { createMailer } = require('../config/mailer');

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLength);
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[character]);
}

async function sendContactEmail({ name, email, message }) {
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER;
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br>');

  const mail = {
    from: `"Portfolio Contact" <${fromAddress}>`,
    to: process.env.RECEIVER_EMAIL,
    replyTo: email,
    subject: `Portfolio contact from ${name}`,
    text: `Name: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
    html: `
      <h2>New portfolio contact message</h2>
      <p><strong>Name:</strong> ${safeName}</p>
      <p><strong>Email:</strong> ${safeEmail}</p>
      <p><strong>Message:</strong></p>
      <div>${safeMessage}</div>
    `
  };

  // Gmail occasionally drops a connection attempt on this network, which
  // surfaces as a timeout. Retrying a fresh connection fixes those blips.
  const attempts = 3;
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const transporter = createMailer();
    try {
      await transporter.sendMail(mail);
      return;
    } catch (error) {
      lastError = error;
      if (!isTransientError(error) || attempt === attempts) throw error;
      console.warn(`SMTP attempt ${attempt} failed (${error.code || error.message}); retrying...`);
      await new Promise(resolve => setTimeout(resolve, 800 * attempt));
    } finally {
      transporter.close();
    }
  }
  throw lastError;
}

const TRANSIENT_CODES = new Set([
  'ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ECONNECTION', 'EPIPE',
  'EHOSTUNREACH', 'ENETUNREACH', 'EAI_AGAIN', 'EDNS', 'ESOCKET', 'ETLS'
]);

function isTransientError(error) {
  if (!error) return false;
  if (error.code === 'EAUTH' || error.code === 'SMTP_CONFIG_MISSING') return false;
  return TRANSIENT_CODES.has(error.code) || error.command === 'CONN';
}

async function submitContact(req, res) {
  const name = cleanText(req.body?.name, 100);
  const email = cleanText(req.body?.email, 254).toLowerCase();
  const message = cleanText(req.body?.message, 5000);

  if (name.length < 2) {
    return res.status(400).json({ success: false, message: 'Please enter a valid name.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email)) {
    return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
  }
  if (message.length < 10) {
    return res.status(400).json({ success: false, message: 'Please enter a message with at least 10 characters.' });
  }

  try {
    await sendContactEmail({ name, email, message });
    return res.status(200).json({ success: true, message: 'Message sent successfully! I will get back to you soon.' });
  } catch (error) {
    console.error('SMTP send failed:', error.code || error.name, '-', error.message);
    if (error.code === 'SMTP_CONFIG_MISSING') {
      return res.status(500).json({
        success: false,
        message: 'The contact form is not configured yet. Please add your SMTP credentials to backend/.env.'
      });
    }
    if (error.code === 'EAUTH') {
      return res.status(502).json({
        success: false,
        message: 'Email login failed. Check that SMTP_USER is correct and SMTP_PASS is a valid app password.'
      });
    }
    return res.status(502).json({ success: false, message: 'Unable to send your message right now. Please try again later.' });
  }
}

module.exports = { submitContact, sendContactEmail, cleanText };
