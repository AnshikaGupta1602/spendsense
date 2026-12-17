import mongoose from 'mongoose';

const reminderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    type: {
      type: String,
      enum: ['bill', 'goal', 'tax'],
      default: 'bill',
    },
    dueDate: {
      type: Date,
      required: true,
    },
    amount: {
      type: Number,
      default: 0,
    },
    email: {
      type: String,
      required: true,
      trim: true,
    },
    lastSentAt: {
      type: Date,
      default: null,
    },
    deliveryNote: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

export const Reminder = mongoose.model('Reminder', reminderSchema);
