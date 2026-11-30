/**
 * Middleware d'authentification pour les MEMBRES (espace membre).
 * Distinct du JWT admin : le token membre contient { type: 'member', memberId, membershipNumber }.
 */
const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'vad-secret-2026';

function memberAuthenticate(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Connexion membre requise' });
  }
  try {
    const decoded = jwt.verify(auth.split(' ')[1], JWT_SECRET);
    if (decoded.type !== 'member') {
      return res.status(403).json({ error: 'Token membre invalide' });
    }
    req.member = decoded; // { type, memberId, membershipNumber, firstName, lastName }
    next();
  } catch (e) {
    res.status(401).json({ error: 'Session membre expirée. Reconnectez-vous.' });
  }
}

module.exports = { memberAuthenticate };
