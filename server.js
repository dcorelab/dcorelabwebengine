<<<<<<< HEAD
// server.js - MongoDB + Unique IP Tracking + Chart Data
// Exported as an Express app for Vercel; listens locally only when run directly.

const express = require('express');
const path = require('path');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
require('dotenv').config();

const { inject } = require('@vercel/analytics');
const connectDB = require('./app/config/db');
const HomeVisit = require('./app/models/homevisit');
const { isAuthenticated } = require('./app/middleware/authmiddlware');

const app = express();

inject();

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

const isConfigured = Boolean(process.env.SESSION_SECRET && process.env.MONGO_URI);

if (!isConfigured) {
  console.error('SESSION_SECRET and MONGO_URI must be configured');
}

// ====================== MIDDLEWARE ======================
app.use((req, res, next) => {
  if (!isConfigured) {
    return res.status(500).send('Server configuration error.');
  }
  next();
});

if (isConfigured) {
  app.use(session({
    secret: process.env.SESSION_SECRET,
    store: MongoStore.create({
      mongoUrl: process.env.MONGO_URI,
      collectionName: 'sessions',
      ttl: 60 * 60 * 24
    }),
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 86400000,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax'
    }
  }));
}

=======
const express = require('express');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config();
const connectDB = require('./app/config/db');
const { PageView, Inquiry } = require('./app/models/adminModels');

const app = express();
app.set('trust proxy', 1);
>>>>>>> origin/main
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(express.json({ limit: '20kb' }));
app.use(require('cookie-parser')());
app.use(express.static(path.join(__dirname, 'public')));
<<<<<<< HEAD

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('Database connection failed:', err.message);
    res.status(503).send('Service temporarily unavailable. Please try again shortly.');
  }
});

// ====================== REAL VISIT TRACKING (MongoDB) ======================
app.use(async (req, res, next) => {
  if (req.method === 'GET' && req.path === '/') {
    try {
      await HomeVisit.create({
        ip: req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress,
        userAgent: req.headers['user-agent'],
        referrer: req.get('referer') || 'Direct'
      });
    } catch (err) {
      console.error('Visit save error:', err);
    }
  }
  next();
});

// ====================== API ROUTES ======================

// 1. Real-time data for dashboard
app.get('/api/vercel-realtime', isAuthenticated, async (req, res) => {
  try {
    const totalViews = await HomeVisit.countDocuments();
    const uniqueIPs = await HomeVisit.distinct('ip');
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);

    const activeNow = await HomeVisit.countDocuments({
      timestamp: { $gte: fiveMinAgo }
    });

    res.json({
      homeHits: totalViews,
      uniqueVisitors: uniqueIPs.length,
      activeNow: activeNow,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Analytics request failed:', err);
    res.status(500).json({ error: 'Unable to load analytics data.' });
  }
});

// 2. Chart data with period support (today, 7, 30, total)
app.get('/api/analytics/chart', isAuthenticated, async (req, res) => {
  try {
    const period = req.query.period || '7';
    if (!['today', '7', '30', 'total'].includes(period)) {
      return res.status(400).json({ error: 'Invalid analytics period.' });
    }

    if (period === 'total') {
      const totalViews = await HomeVisit.countDocuments();
      return res.json({ labels: ['All Time'], views: [totalViews] });
    }

    const match = {};
    let groupBy = { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } };

    if (period === 'today') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      match.timestamp = { $gte: today };
      groupBy = { $hour: '$timestamp' };
    } else if (period === '30') {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      match.timestamp = { $gte: thirtyDaysAgo };
    }

    const result = await HomeVisit.aggregate([
      { $match: match },
      {
        $group: {
          _id: groupBy,
          views: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    const labels = result.map(item => {
      if (period === 'today') return `${item._id}:00`;
      return new Date(item._id).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    });

    const views = result.map(item => item.views);

    res.json({ labels, views });
  } catch (err) {
    console.error('Analytics request failed:', err);
    res.status(500).json({ error: 'Unable to load analytics data.' });
  }
});

// ====================== OTHER ROUTES ======================
=======
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.path.startsWith('/admin')) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

app.post('/api/track', async (req, res) => {
  try {
    const pathName = typeof req.body.path === 'string' ? req.body.path.slice(0, 300) : '';
    const agent = String(req.get('user-agent') || '').slice(0, 500);
    if (!pathName.startsWith('/') || pathName.startsWith('/admin') || req.get('DNT') === '1' || /bot|crawler|spider|slurp|headless/i.test(agent)) return res.sendStatus(204);
    const salt = process.env.ANALYTICS_SALT;
    if (!salt) return res.sendStatus(204);
    const forwarded = req.headers['x-forwarded-for'];
    const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0] : req.ip) || 'unknown';
    const visitorHash = crypto.createHash('sha256').update(`${ip.trim()}${salt}`).digest('hex');
    await PageView.create({ path: pathName, referrer: String(req.body.referrer || 'Direct').slice(0, 500), device: /mobile|android|iphone/i.test(agent) ? 'mobile' : 'desktop', country: String(req.get('x-vercel-ip-country') || '').slice(0, 2), visitorHash });
    res.sendStatus(204);
  } catch (_) { res.sendStatus(204); }
});

>>>>>>> origin/main
app.use('/admin', require('./app/routes/admin/index'));
app.use('/api/admin', require('./app/routes/admin/api'));
app.use('/', require('./app/routes/ui/home.controller'));
<<<<<<< HEAD

app.use((req, res) => {
  res.status(404).send('<h1>404 - Page Not Found</h1><a href="/">Go Home</a>');
});

app.use((err, req, res, next) => {
  console.error('Unhandled request error:', err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(500).send('<h1>500 - Internal Server Error</h1><a href="/">Go Home</a>');
});

module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}
=======
app.post('/api/contact', async (req, res) => {
  try {
    const { name, email, phone = '', company = '', service = '', message } = req.body || {};
    if (![name, email, message].every(v => typeof v === 'string' && v.trim()) || name.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length > 5000) return res.status(400).json({ error: 'Please provide valid contact details.' });
    await connectDB();
    const inquiry = await Inquiry.create({ name: name.trim(), email: email.trim().toLowerCase(), phone: String(phone).slice(0, 50), company: String(company).slice(0, 120), service: String(service).slice(0, 120), message: message.trim(), status: 'New' });
    if (process.env.FROM_MAIL && process.env.GMAIL_APP_PASSWORD && process.env.ADMIN_EMAIL) {
      try {
        const nodemailer = require('nodemailer');
        await nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.FROM_MAIL, pass: process.env.GMAIL_APP_PASSWORD } }).sendMail({ from: process.env.FROM_MAIL, to: process.env.ADMIN_EMAIL, subject: 'New website inquiry', text: `${inquiry.name} (${inquiry.email})\n${inquiry.message}` });
      } catch (_) { /* Persisted inquiry remains available in the CRM. */ }
    }
    res.status(201).json({ ok: true });
  } catch (_) { res.status(500).json({ error: 'Unable to save your inquiry right now.' }); }
});
app.use((req, res) => res.status(404).send('<h1>404 - Page Not Found</h1><a href="/">Go Home</a>'));
app.use((err, req, res, _next) => {
  // Avoid returning database, auth or provider details to visitors.
  if (req.path.startsWith('/api/')) return res.status(500).json({ error: 'Request could not be completed.' });
  res.status(500).send('Something went wrong. Please try again later.');
});

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
module.exports = app;
>>>>>>> origin/main
