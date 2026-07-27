import express from 'express';
import cors from 'cors';
import db from './database.js';

const app = express();
app.use(cors());
app.use(express.json());

// ---- Companies ----

app.get('/api/companies', (req, res) => {
  const companies = db.prepare('SELECT * FROM companies ORDER BY created_at DESC').all();
  const counts = db.prepare("SELECT company_id, COUNT(*) as round_count, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed FROM rounds GROUP BY company_id").all();
  const countMap = {};
  for (const c of counts) countMap[c.company_id] = c;
  const result = companies.map(c => ({
    ...c,
    round_count: countMap[c.id]?.round_count || 0,
    completed_rounds: countMap[c.id]?.completed || 0,
  }));
  res.json(result);
});

app.get('/api/companies/:id', (req, res) => {
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(req.params.id);
  if (!company) return res.status(404).json({ error: 'Not found' });
  const rounds = db.prepare('SELECT * FROM rounds WHERE company_id = ? ORDER BY date ASC').all(req.params.id);
  res.json({ ...company, rounds });
});

app.post('/api/companies', (req, res) => {
  const { name, role, package: pkg, eligibility, location, notes, status } = req.body;
  if (!name) return res.status(400).json({ error: 'Company name is required' });
  const result = db.prepare('INSERT INTO companies (name, role, package, eligibility, location, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?)').run(name, role || '', pkg || '', eligibility || '', location || '', notes || '', status || 'yet_to_start');
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(company);
});

app.put('/api/companies/:id', (req, res) => {
  const { name, role, package: pkg, eligibility, location, notes, status } = req.body;
  db.prepare('UPDATE companies SET name=?, role=?, package=?, eligibility=?, location=?, notes=?, status=? WHERE id=?').run(name, role || '', pkg || '', eligibility || '', location || '', notes || '', status || 'yet_to_start', req.params.id);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(req.params.id);
  res.json(company);
});

app.delete('/api/companies/:id', (req, res) => {
  db.prepare('DELETE FROM companies WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ---- Rounds ----

app.get('/api/rounds', (req, res) => {
  const { company_id, status } = req.query;
  let sql = 'SELECT r.*, c.name as company_name FROM rounds r JOIN companies c ON r.company_id = c.id';
  const conditions = [];
  const params = [];
  if (company_id) { conditions.push('r.company_id = ?'); params.push(company_id); }
  if (status) { conditions.push('r.status = ?'); params.push(status); }
  if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
  sql += ' ORDER BY r.date ASC, r.time ASC';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/rounds/upcoming', (req, res) => {
  const rounds = db.prepare(`
    SELECT r.*, c.name as company_name 
    FROM rounds r JOIN companies c ON r.company_id = c.id 
    WHERE r.status = 'scheduled' AND r.date != '' AND r.date >= date('now')
    ORDER BY r.date ASC, r.time ASC
    LIMIT 10
  `).all();
  res.json(rounds);
});

app.post('/api/rounds', (req, res) => {
  const { company_id, name, date, time, status, venue, notes } = req.body;
  if (!company_id || !name) return res.status(400).json({ error: 'Company ID and round name are required' });
  const result = db.prepare('INSERT INTO rounds (company_id, name, date, time, status, venue, notes) VALUES (?, ?, ?, ?, ?, ?, ?)').run(company_id, name, date || '', time || '', status || 'not_announced', venue || '', notes || '');
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(round);
});

app.put('/api/rounds/:id', (req, res) => {
  const { name, date, time, status, venue, notes } = req.body;
  db.prepare('UPDATE rounds SET name=?, date=?, time=?, status=?, venue=?, notes=? WHERE id=?').run(name || '', date || '', time || '', status || 'not_announced', venue || '', notes || '', req.params.id);
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(req.params.id);
  res.json(round);
});

app.delete('/api/rounds/:id', (req, res) => {
  db.prepare('DELETE FROM rounds WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ---- Stats ----
app.get('/api/stats', (req, res) => {
  const totalCompanies = db.prepare('SELECT COUNT(*) as count FROM companies').get().count;
  const totalRounds = db.prepare('SELECT COUNT(*) as count FROM rounds').get().count;
  const upcomingRounds = db.prepare("SELECT COUNT(*) as count FROM rounds WHERE status = 'scheduled' AND date != '' AND date >= date('now')").get().count;
  const completedRounds = db.prepare("SELECT COUNT(*) as count FROM rounds WHERE status = 'completed'").get().count;
  const notAnnounced = db.prepare("SELECT COUNT(*) as count FROM rounds WHERE status = 'not_announced'").get().count;
  const yetToStart = db.prepare("SELECT COUNT(*) as count FROM companies WHERE status = 'yet_to_start'").get().count;
  const active = db.prepare("SELECT COUNT(*) as count FROM companies WHERE status = 'active'").get().count;
  const completed = db.prepare("SELECT COUNT(*) as count FROM companies WHERE status = 'completed'").get().count;
  res.json({ totalCompanies, totalRounds, upcomingRounds, completedRounds, notAnnounced, yetToStart, active, completedCompanies: completed });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log('Backend running on port ' + PORT));