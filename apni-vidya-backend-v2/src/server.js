require('dotenv').config();
const { validateEnv } = require('./config/env');

// Validate critical environment configuration before anything else boots.
// In production this hard-stops on an insecure/default JWT_SECRET.
validateEnv();

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const { corsOptions } = require('./config/cors');
const { apiLimiter, authLimiter } = require('./middleware/rateLimit');
const errorHandler = require('./middleware/error');

const authRoutes = require('./routes/auth');
const instituteRoutes = require('./routes/institute');
const enrollmentRoutes = require('./routes/enrollment');
const batchRoutes = require('./routes/batch');
const questionRoutes = require('./routes/question');
const testRoutes = require('./routes/test');
const notificationRoutes = require('./routes/notification');
const announcementRoutes = require('./routes/announcement');
const dashboardRoutes = require('./routes/dashboard');
const publicRoutes = require('./routes/public');
const parentReportRoutes = require('./routes/parentReport');
const studentRoutes = require('./routes/student');

const app = express();

// Trust the first proxy hop (load balancer / reverse proxy) so req.ip reflects
// the real client address for rate limiting, not the proxy's.
app.set('trust proxy', 1);

// Security response headers (CSP, HSTS, X-Frame-Options, etc.).
app.use(helmet({frameguard:{action:'deny'},contentSecurityPolicy:{directives:{
  "script-src":["'self'","'wasm-unsafe-eval'","https://checkout.razorpay.com"],
  "worker-src":["'self'","blob:"], "img-src":["'self'","data:","blob:","https:"],
  "frame-ancestors":["'none'"], "frame-src":["'self'","blob:","https://*.razorpay.com"],
  "connect-src":["'self'","blob:","data:","https://*.razorpay.com"],
  "form-action":["'self'","https://*.razorpay.com"]
}}}));
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));

// Request logging — concise in dev, Apache-combined in production. Health
// checks are skipped to keep logs signal-rich.
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev', {
  skip: (req) => req.path === '/api/health' || process.env.NODE_ENV === 'test',
}));

// General per-user (falls back to per-IP) limiter across the API surface.
app.use('/api/', apiLimiter);

// Stricter limiter on credential endpoints to blunt brute-force attempts.
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/signup', authLimiter);
app.use('/api/auth/forgot', authLimiter);
app.use('/api/auth/reset', authLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/institutes', instituteRoutes);
app.use('/api/teachers', require('./routes/teacher'));
app.use('/api/enrollment', enrollmentRoutes);
app.use('/api/batches', batchRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/tests', testRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/parent-reports', parentReportRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/superadmin', require('./routes/superadmin'));
app.use('/api/leaderboard', require('./routes/leaderboard'));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Unknown API route -> clean 404 (instead of falling through to a generic 500).
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Serve frontend static files
const privatePages = [
  '/admin-portal', '/admin', '/superadmin', '/super-admin', '/teacher', '/student', '/parent',
  '/enroll', '/portfolio', '/report', '/reset-password', '/forgot-password', '/change-password',
  '/setup-profile', '/play-test', '/leaderboard',
];
app.use(privatePages, (_req, res, next) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});
app.use(/^\/(?:(?:super-?admin|admin|teacher|student|parent)\/)?(?:uploads|courses|payments|fees|attendance|live-classes|timetable|planner|materials)(?:\/|$)/i, (_req, res) => res.sendStatus(404));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.use(errorHandler);

// Only start listening when run directly (`node src/server.js`). When imported
// by tests (supertest) the app is used without binding a port.
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Apni Vidya API running on port ${PORT}`);
  });
}

module.exports = app;
