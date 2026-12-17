import { verifyJwt } from '../services/cryptoService.js';

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  const payload = verifyJwt(token);
  if (!payload || !payload.sub) {
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }

  req.user = {
    id: payload.sub,
    email: payload.email,
    mode: payload.mode || 'student',
  };
  next();
}
