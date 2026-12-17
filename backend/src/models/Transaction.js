import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    type: {
      type: String,
      enum: ['debit', 'credit'],
      required: true,
      index: true,
    },
    balance: {
      type: Number,
      default: null,
    },
    category: {
      type: String,
      default: 'Other',
      index: true,
    },
    categorizedBy: {
      type: String,
      enum: ['learned_rule', 'rule', 'llm', 'user', 'pending'],
      default: 'rule',
    },
    isUnclear: {
      type: Boolean,
      default: false,
      index: true,
    },
    aiReason: {
      type: String,
      default: '',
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
    uploadBatchId: {
      type: String,
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Transaction = mongoose.model('Transaction', transactionSchema);
