require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const contactRouter = require('./routes/contact');
const { isAllowedOrigin } = require('./config/origin');

const app = express();
const port = Number(process.env.PORT) || 3001;
const allowedOrigin = process.env.CONTACT_ALLOWED_ORIGIN || 'http://localhost:4173';

app.disable('x-powered-by');
app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin, allowedOrigin)) {
      callback(null, true);
    } else {
      callback(new Error('Origin is not allowed'));
    }
  },
  methods: ['POST', 'OPTIONS']
}));
app.use(express.json({ limit: '20kb' }));

app.use('/api/contact', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many messages. Please try again later.' }
}));
app.use('/api/contact', contactRouter);

app.use((error, req, res, next) => {
  if (error instanceof SyntaxError) {
    return res.status(400).json({ success: false, message: 'Invalid request data.' });
  }
  if (error.message === 'Origin is not allowed') {
    return res.status(403).json({ success: false, message: 'Request origin is not allowed.' });
  }
  console.error('Server error:', error.message);
  res.status(500).json({ success: false, message: 'Unable to send your message right now.' });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Contact server listening on port ${port}`);
  });
}

module.exports = app;
