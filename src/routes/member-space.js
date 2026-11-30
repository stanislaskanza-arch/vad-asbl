/**
 * Espace membre (côté membre)
 * - Connexion avec numéro d'adhérent (ou email) + mot de passe
 * - Accès au profil, compte AIP, cotisations, lien de parrainage
 */
const router = require('express').Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { memberAuthenticate } = require('../middleware/member-auth');
const JWT_SECRET = process.env.JWT_SECRET || 'vad-secret-2026';

// POST /login — connexion membre
router.post('/login', async (req, res) => {
  try {
    const { login, password } = req.body;
    if (!login || !password) return res.status(400).json({ error: 'Numéro d\'adhérent (ou email) et mot de passe requis' });

    // Recherche par numéro d'adhérent, puis par email
    let member = await req.prisma.member.findUnique({ where: { membershipNumber: login.trim() } });
    if (!member) {
      member = await req.prisma.member.findFirst({ where: { email: login.trim() } });
    }
    if (!member) return res.status(401).json({ error: 'Membre introuvable. Vérifiez votre numéro d\'adhérent.' });
    if (!member.loginEnabled || !member.passwordHash) {
      return res.status(403).json({ error: 'Votre accès n\'est pas encore activé. Contactez l\'administration de VAD.' });
    }
    if (member.status !== 'active') {
      return res.status(403).json({ error: 'Votre adhésion n\'est plus active.' });
    }
    const valid = await bcrypt.compare(password, member.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Mot de passe incorrect' });

    await req.prisma.member.update({ where: { id: member.id }, data: { lastLogin: new Date() } });

    const token = jwt.sign(
      { type: 'member', memberId: member.id, membershipNumber: member.membershipNumber, firstName: member.firstName, lastName: member.lastName },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    res.json({
      token,
      member: {
        id: member.id,
        membershipNumber: member.membershipNumber,
        firstName: member.firstName,
        lastName: member.lastName,
        email: member.email,
        phone: member.phone,
        city: member.city,
        membershipType: member.membershipType,
        registrationDate: member.registrationDate,
      },
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Toutes les routes suivantes nécessitent un token membre
router.use(memberAuthenticate);

// GET /me — profil complet du membre connecté
router.get('/me', async (req, res) => {
  try {
    const member = await req.prisma.member.findUnique({
      where: { id: req.member.memberId },
      include: {
        sponsor: { select: { firstName: true, lastName: true, membershipNumber: true } },
        sponsored: { select: { id: true, firstName: true, lastName: true, membershipNumber: true, registrationDate: true }, orderBy: { registrationDate: 'desc' } },
        aipAccount: { include: { transactions: { orderBy: { createdAt: 'desc' }, take: 10 } } },
        referralLinks: true,
        _count: { select: { sponsored: true, contributions: true } },
      },
    });
    if (!member) return res.status(404).json({ error: 'Membre introuvable' });
    res.json({ ...member, name: `${member.firstName} ${member.lastName}` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /contributions — mes cotisations
router.get('/contributions', async (req, res) => {
  try {
    const items = await req.prisma.contribution.findMany({
      where: { memberId: req.member.memberId },
      include: { contributionType: { select: { code: true, name: true } } },
      orderBy: { paymentDate: 'desc' },
      take: 50,
    });
    const total = items.reduce((s, c) => s + (c.currency === 'USD' ? c.amount * 2850 : c.amount), 0);
    res.json({ items, totalCDF: total, count: items.length });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /aip — mon compte AIP
router.get('/aip', async (req, res) => {
  try {
    const account = await req.prisma.aipAccount.findUnique({
      where: { memberId: req.member.memberId },
      include: { transactions: { orderBy: { createdAt: 'desc' }, take: 20 } },
    });
    if (!account) return res.json({ balance: 0, totalCredited: 0, totalDebited: 0, transactions: [] });
    res.json(account);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
