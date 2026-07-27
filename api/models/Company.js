import mongoose from 'mongoose';

const companySchema = new mongoose.Schema({
  name: { type: String, required: true },
  role: { type: String, default: '' },
  package: { type: String, default: '' },
  eligibility: { type: String, default: '' },
  location: { type: String, default: '' },
  notes: { type: String, default: '' },
  status: { type: String, enum: ['yet_to_start', 'active', 'completed'], default: 'yet_to_start' },
}, { timestamps: true });

export default mongoose.models.Company || mongoose.model('Company', companySchema);