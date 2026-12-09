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

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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
app.use('/admin', require('./app/routes/admin/index'));
app.use('/', require('./app/routes/ui/home.controller'));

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
