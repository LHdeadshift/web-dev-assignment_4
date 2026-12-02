const jwt = require('jsonwebtoken');

function createAuth({ secret, expiresIn }) {
  function issueToken(user) {
    return jwt.sign({ email: user.email, role: user.role }, secret, {
      subject: user._id.toString(), expiresIn,
    });
  }

  function requireAuth(req, res, next) {
    const header = req.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'Bearer token required' });
    try {
      req.auth = jwt.verify(token, secret);
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  function requireRole(...roles) {
    return (req, res, next) => roles.includes(req.auth?.role)
      ? next()
      : res.status(403).json({ error: 'Insufficient role' });
  }

  return { issueToken, requireAuth, requireRole };
}

module.exports = { createAuth };
