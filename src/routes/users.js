/**
 * Gestion des utilisateurs (admin)
 * Permet d'attribuer / réinitialiser un mot de passe à chaque membre adhérent
 * afin qu'il puisse accéder à l'espace membre.
 *
 * Login membre : numéro d'adhérent (ou email) + mot de passe.
 */
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { authenticate } = require('../middleware/auth');

// Toutes les routes nécessitent un admin connecté
router.use(authenticate);

// Génère un mot de passe aléatoire lisible (sans caractères ambigus)
function generatePassword(len = 8) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pw = '';
  for (let i = 0; i < len; i++) pw += chars[Math.floor(Math.random() * chars.length)];
  return pw;
}

// GET / — liste des membres avec leur statut de connexion
router.get('/', async (req, res) => {
  try {
    const { q } = req.query;
    const where = {};
    if (q) {
      where.OR = [
        { firstName: { contains: q } },
        { lastName: { contains: q } },
        { membershipNumber: { contains: q } },
        { email: { contains: q } },
        { phone: { contains: q } },
      ];
    }
    const members = await req.prisma.member.findMany({
      where,
      select: {
        id: true,
        membershipNumber: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        city: true,
        status: true,
        membershipType: true,
        loginEnabled: true,
        passwordHash: true,
        lastLogin: true,
        registrationDate: true,
      },
      orderBy: { firstName: 'asc' },
    });
    const items = members.map(m => ({
      id: m.id,
      membershipNumber: m.membershipNumber,
      firstName: m.firstName,
      lastName: m.lastName,
      name: `${m.firstName} ${m.lastName}`,
      email: m.email,
      phone: m.phone,
      city: m.city,
      status: m.status,
      membershipType: m.membershipType,
      loginEnabled: m.loginEnabled,
      hasPassword: !!m.passwordHash,
      lastLogin: m.lastLogin,
      registrationDate: m.registrationDate,
    }));
    const stats = {
      total: items.length,
      enabled: items.filter(m => m.loginEnabled).length,
      withPassword: items.filter(m => m.hasPassword).length,
      active: items.filter(m => m.status === 'active').length,
    };
    res.json({ items, stats });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /:memberId/credentials — attribuer / définir un mot de passe + activer l'accès
// body: { password } ou { generate: true } pour générer automatiquement
router.post('/:memberId/credentials', async (req, res) => {
  try {
    const member = await req.prisma.member.findUnique({ where: { id: req.params.memberId } });
    if (!member) return res.status(404).json({ error: 'Membre introuvable' });
    if (member.status !== 'active') return res.status(400).json({ error: 'Ce membre n\'est pas actif' });

    let password = req.body.password;
    if (req.body.generate || !password) {
      password = generatePassword(8);
    }
    if (String(password).length < 4) return res.status(400).json({ error: 'Le mot de passe doit faire au moins 4 caractères' });

    const passwordHash = await bcrypt.hash(String(password), 12);
    await req.prisma.member.update({
      where: { id: member.id },
      data: { passwordHash, loginEnabled: true },
    });

    res.json({
      ok: true,
      message: 'Mot de passe attribué. Le membre peut maintenant se connecter.',
      membershipNumber: member.membershipNumber,
      login: member.membershipNumber,
      email: member.email,
      password,
      loginEnabled: true,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /:memberId/reset-password — réinitialiser (génère un nouveau mot de passe)
router.post('/:memberId/reset-password', async (req, res) => {
  try {
    const member = await req.prisma.member.findUnique({ where: { id: req.params.memberId } });
    if (!member) return res.status(404).json({ error: 'Membre introuvable' });
    const password = generatePassword(8);
    const passwordHash = await bcrypt.hash(password, 12);
    await req.prisma.member.update({
      where: { id: member.id },
      data: { passwordHash, loginEnabled: true },
    });
    res.json({
      ok: true,
      message: 'Nouveau mot de passe généré.',
      membershipNumber: member.membershipNumber,
      login: member.membershipNumber,
      password,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /:memberId/toggle — activer / désactiver l'accès (sans changer le mot de passe)
router.post('/:memberId/toggle', async (req, res) => {
  try {
    const member = await req.prisma.member.findUnique({ where: { id: req.params.memberId } });
    if (!member) return res.status(404).json({ error: 'Membre introuvable' });
    if (!member.passwordHash && !member.loginEnabled) {
      return res.status(400).json({ error: 'Aucun mot de passe défini. Attribuez d\'abord un mot de passe.' });
    }
    const newValue = !member.loginEnabled;
    await req.prisma.member.update({
      where: { id: member.id },
      data: { loginEnabled: newValue },
    });
    res.json({ ok: true, loginEnabled: newValue, message: newValue ? 'Accès activé' : 'Accès désactivé' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
