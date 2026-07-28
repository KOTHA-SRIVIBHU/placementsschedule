import mongoose from 'mongoose';

const logSchema = new mongoose.Schema({
  action: { type: String, required: true, enum: ['create', 'update', 'delete'] },
  entity: { type: String, required: true, enum: ['company', 'round'] },
  entityName: { type: String, default: '' },
  details: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now },
});

export default mongoose.models.Log || mongoose.model('Log', logSchema);
