import mongoose from 'mongoose';

const roundSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true },
  date: { type: String, default: '' },
  time: { type: String, default: '' },
  status: { type: String, enum: ['scheduled', 'completed', 'cancelled', 'not_announced'], default: 'not_announced' },
  venue: { type: String, default: '' },
  notes: { type: String, default: '' },
}, { timestamps: true });

export default mongoose.models.Round || mongoose.model('Round', roundSchema);