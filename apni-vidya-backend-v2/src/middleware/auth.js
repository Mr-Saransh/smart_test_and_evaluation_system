const jwt = require('jsonwebtoken');

async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  let decoded;
  try {
    decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  try {
    const { rows: [user] } = await require('../config/db').query(
      'SELECT role,must_reset_password,session_version FROM users WHERE id=$1 AND is_active', [decoded.id]
    );
    if (!user || user.role !== decoded.role || user.session_version !== (decoded.version ?? 0)) {
      return res.status(401).json({ error: 'Session no longer valid' });
    }
    if (decoded.institute_code) {
      const link = await require('../services/identity').membership(decoded, decoded.institute_code);
      if (!link) return res.status(401).json({ error: 'Institute access expired' });
      Object.assign(decoded, link);
    }
    const onboardingRoutes = ['/api/auth/me', '/api/auth/change-password', '/api/institutes/mine'];
    if (user.must_reset_password && !onboardingRoutes.includes(req.originalUrl.split('?')[0])) {
      return res.status(403).json({ error: 'Change your temporary password first' });
    }
    req.user = decoded;
    next();
  } catch (err) {
    next(err);
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

// Institute Ownership Middleware
// This checks if the user has access to the institute_id provided in params, query, or body.
const { hasInstituteAccess } = require('../utils/access');

function enforceTenant(req, res, next) {
  const institute_id = req.params.institute_id || req.body.institute_id || req.query.institute_id || req.headers['x-institute-id'];
  
  if (!institute_id) {
    // If no explicit institute_id is provided, we can either block it or pass it on.
    // For strict enforcement on tenant-specific routes, we should require it.
    return res.status(400).json({ error: 'institute_id is required' });
  }

  hasInstituteAccess(req.user, institute_id)
    .then(hasAccess => {
      if (!hasAccess) {
        return res.status(403).json({ error: 'Not authorized for this institute' });
      }
      // Attach the verified institute_id to req for downstream controllers to use safely.
      req.institute_id = institute_id;
      next();
    })
    .catch(next);
}

module.exports = { authenticate, authorize, enforceTenant };
