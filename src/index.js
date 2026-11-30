const express = require('express');
const cors = require('cors');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use((req, res, next) => { req.prisma = prisma; next(); });

// Santé du service
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'VAD API', time: new Date().toISOString() }));

// Routes API
app.use('/api/auth', require('./routes/auth'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/members', require('./routes/members'));
app.use('/api/finances', require('./routes/finances'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/sponsors', require('./routes/sponsors'));
app.use('/api/referrals', require('./routes/referrals'));
app.use('/api/forecasts', require('./routes/forecasts'));
app.use('/api/misc', require('./routes/misc'));
app.use('/api/content', require('./routes/content'));
app.use('/api/newsletter', require('./routes/newsletter'));
app.use('/api/contact', require('./routes/contact'));
app.use('/api/users', require('./routes/users'));
app.use('/api/member', require('./routes/member-space'));

// Frontend intégré — HTML jamais mis en cache (toujours la dernière version)
app.use(express.static(path.join(__dirname, '../public'), { 
  setHeaders: (res, filepath) => {
    if (filepath.endsWith('.html')) {
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));
app.get('*', (req, res) => {
  res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(__dirname, '../public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 VAD Application lancée sur http://0.0.0.0:${PORT}`);
});
