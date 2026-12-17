import mongoose from 'mongoose';

const consentLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    dpdpVersion: {
      type: String,
      default: 'DPDP-Act-2023-v1',
    },
    acceptedAt: {
      type: Date,
      default: Date.now,
    },
    bankFormat: {
      type: String,
      default: 'custom',
    },
    accountLast4: {
      type: String,
      default: null,
      maxlength: 4,
    },
    rowCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

export const ConsentLog = mongoose.model('ConsentLog', consentLogSchema);
