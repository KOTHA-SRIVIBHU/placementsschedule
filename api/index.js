import express from 'express';
import cors from 'cors';
import { connectDB } from './db.js';
import Company from './models/Company.js';
import Round from './models/Round.js';
import Log from './models/Log.js';

const app = express();
app.use(cors());
app.use(express.json());

// Helper to create a log entry
async function createLog(action, entity, entityName, details = '') {
  try {
    await Log.create({ action, entity, entityName, details });
  } catch (e) {
    console.error('Failed to create log:', e);
  }
}

// ---- Companies ----

app.get('/api/companies', async (req, res) => {
  await connectDB();
  const companies = await Company.find().sort({ createdAt: -1 }).lean();
  const roundCounts = await Round.aggregate([
    { $group: { _id: '$company', count: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } }
  ]);
  const countMap = {};
  for (const c of roundCounts) countMap[c._id.toString()] = c;
  const result = companies.map(c => ({
    ...c, id: c._id,
    round_count: countMap[c._id.toString()]?.count || 0,
    completed_rounds: countMap[c._id.toString()]?.completed || 0,
  }));
  res.json(result);
});

app.get('/api/companies/:id', async (req, res) => {
  await connectDB();
  const company = await Company.findById(req.params.id).lean();
  if (!company) return res.status(404).json({ error: 'Not found' });
  const rounds = await Round.find({ company: req.params.id }).sort({ date: 1 }).lean();
  res.json({ ...company, id: company._id, rounds: rounds.map(r => ({ ...r, id: r._id, company_id: r.company })) });
});

app.post('/api/companies', async (req, res) => {
  await connectDB();
  const { name, role, package: pkg, eligibility, location, notes, status } = req.body;
  if (!name) return res.status(400).json({ error: 'Company name is required' });
  const company = await Company.create({ name, role, eligibility, package: pkg, location, notes, status });
  await createLog('create', 'company', name, `Created company "${name}" with role "${role || 'N/A'}"`);
  res.status(201).json({ ...company.toObject(), id: company._id });
});

app.put('/api/companies/:id', async (req, res) => {
  await connectDB();
  const { name, role, package: pkg, eligibility, location, notes, status } = req.body;
  const company = await Company.findByIdAndUpdate(req.params.id, { name, role, eligibility, package: pkg, location, notes, status }, { new: true }).lean();
  await createLog('update', 'company', name, `Updated company "${name}" — status: ${status || 'N/A'}`);
  res.json({ ...company, id: company._id });
});

app.delete('/api/companies/:id', async (req, res) => {
  await connectDB();
  const company = await Company.findById(req.params.id).lean();
  const companyName = company?.name || 'Unknown';
  await Round.deleteMany({ company: req.params.id });
  await Company.findByIdAndDelete(req.params.id);
  await createLog('delete', 'company', companyName, `Deleted company "${companyName}" and all its rounds`);
  res.json({ success: true });
});

// ---- Rounds ----

app.get('/api/rounds', async (req, res) => {
  await connectDB();
  const { company_id, status } = req.query;
  const filter = {};
  if (company_id) filter.company = company_id;
  if (status) filter.status = status;
  const rounds = await Round.find(filter).populate('company', 'name').sort({ date: 1, time: 1 }).lean();
  res.json(rounds.map(r => ({ ...r, id: r._id, company_id: r.company?._id, company_name: r.company?.name })));
});

app.get('/api/rounds/upcoming', async (req, res) => {
  await connectDB();
  const today = new Date().toISOString().slice(0, 10);
  const rounds = await Round.find({ status: 'scheduled', date: { $ne: '', $gte: today } })
    .populate('company', 'name').sort({ date: 1, time: 1 }).limit(10).lean();
  res.json(rounds.map(r => ({ ...r, id: r._id, company_id: r.company?._id, company_name: r.company?.name })));
});

app.post('/api/rounds', async (req, res) => {
  await connectDB();
  const { company_id, name, date, time, status, venue, notes } = req.body;
  if (!company_id || !name) return res.status(400).json({ error: 'Company ID and round name are required' });
  const company = await Company.findById(company_id).lean();
  const round = await Round.create({ company: company_id, name, date: date || '', time: time || '', status: status || 'not_announced', venue: venue || '', notes: notes || '' });
  await createLog('create', 'round', name, `Added round "${name}" for ${company?.name || 'Unknown'}`);
  res.status(201).json({ ...round.toObject(), id: round._id, company_id: round.company });
});

app.put('/api/rounds/:id', async (req, res) => {
  await connectDB();
  const { name, date, time, status, venue, notes } = req.body;
  const round = await Round.findByIdAndUpdate(req.params.id, { name, date, time, status, venue, notes }, { new: true }).lean();
  const company = await Company.findById(round.company).lean();
  await createLog('update', 'round', name, `Updated round "${name}" for ${company?.name || 'Unknown'} — status: ${status}`);
  res.json({ ...round, id: round._id, company_id: round.company });
});

app.delete('/api/rounds/:id', async (req, res) => {
  await connectDB();
  const round = await Round.findById(req.params.id).populate('company', 'name').lean();
  const roundName = round?.name || 'Unknown';
  const companyName = round?.company?.name || 'Unknown';
  await Round.findByIdAndDelete(req.params.id);
  await createLog('delete', 'round', roundName, `Deleted round "${roundName}" from ${companyName}`);
  res.json({ success: true });
});

// ---- Logs ----

app.get('/api/logs', async (req, res) => {
  await connectDB();
  const logs = await Log.find().sort({ timestamp: -1 }).limit(100).lean();
  res.json(logs.map(l => ({ ...l, id: l._id })));
});

// ---- Stats ----

app.get('/api/stats', async (req, res) => {
  await connectDB();
  const totalCompanies = await Company.countDocuments();
  const totalRounds = await Round.countDocuments();
  const today = new Date().toISOString().slice(0, 10);
  const upcomingRounds = await Round.countDocuments({ status: 'scheduled', date: { $ne: '', $gte: today } });
  const completedRounds = await Round.countDocuments({ status: 'completed' });
  const notAnnounced = await Round.countDocuments({ status: 'not_announced' });
  const yetToStart = await Company.countDocuments({ status: 'yet_to_start' });
  const active = await Company.countDocuments({ status: 'active' });
  const completed = await Company.countDocuments({ status: 'completed' });
  res.json({ totalCompanies, totalRounds, upcomingRounds, completedRounds, notAnnounced, yetToStart, active, completedCompanies: completed });
});

export default app;