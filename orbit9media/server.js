// ══════════════════════════════════════════════════════════
//  Orbit9Media — Express Backend Server
//  - GET  /api/news          → public news feed
//  - POST /api/admin/login   → admin login
//  - GET  /api/admin/articles         → list all articles
//  - POST /api/admin/articles         → add new article
//  - PUT  /api/admin/articles/:id     → edit article
//  - DELETE /api/admin/articles/:id   → delete article
//  - PATCH /api/admin/articles/:id/toggle → publish/unpublish
// ══════════════════════════════════════════════════════════
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const fs      = require('fs');

const app  = express();
const PORT = process.env.PORT || 3000;
const DB   = path.join(__dirname, 'data', 'db.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── DB helpers ─────────────────────────────────────────
function readDB()      { return JSON.parse(fs.readFileSync(DB, 'utf8')); }
function writeDB(data) { fs.writeFileSync(DB, JSON.stringify(data, null, 2)); }

// ── Auth middleware ─────────────────────────────────────
function auth(req, res, next) {
  const token = req.headers['x-admin-token'];
  const db    = readDB();
  if (token !== db.adminPassword) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

// ── Localize helper ─────────────────────────────────────
function localizeArticle(a, lang) {
  return {
    id:        a.id,
    type:      a.type,
    district:  a.district,
    thumb:     a.thumb,
    published: a.published,
    date:      a.date,
    category:  a[`category_${lang}`] || a.category_en,
    title:     a[`title_${lang}`]    || a.title_en,
    excerpt:   a[`excerpt_${lang}`]  || a.excerpt_en,
    source:    a[`source_${lang}`]   || a.source_en,
    meta:      a[`meta_${lang}`]     || a.meta_en,
  };
}

// ══ PUBLIC API ══════════════════════════════════════════

// GET /api/news?lang=en|ml
app.get('/api/news', (req, res) => {
  const lang = req.query.lang === 'ml' ? 'ml' : 'en';
  const db   = readDB();
  const pub  = db.articles.filter(a => a.published);
  res.json({
    lang,
    articles: pub.map(a => localizeArticle(a, lang))
  });
});

// GET /api/articles/:id
app.get('/api/articles/:id', (req, res) => {
  const lang = req.query.lang === 'ml' ? 'ml' : 'en';
  const db   = readDB();
  const a    = db.articles.find(a => a.id === parseInt(req.params.id));
  if (!a) return res.status(404).json({ error: 'Not found' });
  res.json(localizeArticle(a, lang));
});

// ══ ADMIN API ═══════════════════════════════════════════

// POST /api/admin/login
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;
  const db = readDB();
  if (password === db.adminPassword) {
    res.json({ success: true, token: db.adminPassword });
  } else {
    res.status(401).json({ error: 'Wrong password' });
  }
});

// GET /api/admin/articles  (all articles including unpublished)
app.get('/api/admin/articles', auth, (req, res) => {
  const db = readDB();
  res.json({ articles: db.articles });
});

// POST /api/admin/articles  (add new article)
app.post('/api/admin/articles', auth, (req, res) => {
  const db   = readDB();
  const body = req.body;
  const newArticle = {
    id:           db.nextId++,
    type:         body.type         || 'latest',
    district:     body.district     || 'Kerala',
    thumb:        body.thumb        || 'ct1',
    published:    body.published !== undefined ? body.published : true,
    date:         body.date         || new Date().toISOString().split('T')[0],
    category_en:  body.category_en  || '',
    category_ml:  body.category_ml  || '',
    title_en:     body.title_en     || '',
    title_ml:     body.title_ml     || '',
    excerpt_en:   body.excerpt_en   || '',
    excerpt_ml:   body.excerpt_ml   || '',
    source_en:    body.source_en    || 'Orbit9Media',
    source_ml:    body.source_ml    || 'ഓർബിറ്റ്9 മീഡിയ',
    meta_en:      body.meta_en      || '',
    meta_ml:      body.meta_ml      || '',
  };
  db.articles.unshift(newArticle); // add to top
  writeDB(db);
  res.json({ success: true, article: newArticle });
});

// PUT /api/admin/articles/:id  (edit article)
app.put('/api/admin/articles/:id', auth, (req, res) => {
  const db  = readDB();
  const idx = db.articles.findIndex(a => a.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  db.articles[idx] = { ...db.articles[idx], ...req.body, id: db.articles[idx].id };
  writeDB(db);
  res.json({ success: true, article: db.articles[idx] });
});

// DELETE /api/admin/articles/:id
app.delete('/api/admin/articles/:id', auth, (req, res) => {
  const db  = readDB();
  const idx = db.articles.findIndex(a => a.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  db.articles.splice(idx, 1);
  writeDB(db);
  res.json({ success: true });
});

// PATCH /api/admin/articles/:id/toggle  (publish / unpublish)
app.patch('/api/admin/articles/:id/toggle', auth, (req, res) => {
  const db  = readDB();
  const a   = db.articles.find(a => a.id === parseInt(req.params.id));
  if (!a) return res.status(404).json({ error: 'Not found' });
  a.published = !a.published;
  writeDB(db);
  res.json({ success: true, published: a.published });
});

// ── Serve frontend ──────────────────────────────────────
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('*',      (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`\n🌿 Orbit9Media running at http://localhost:${PORT}`);
  console.log(`   🔐 Admin panel: http://localhost:${PORT}/admin`);
  console.log(`   📰 Public site: http://localhost:${PORT}\n`);
});
