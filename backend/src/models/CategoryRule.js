import mongoose from 'mongoose';

const categoryRuleSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    pattern: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    category: {
      type: String,
      required: true,
      enum: [
        'Rent',
        'Food',
        'Travel',
        'Shopping',
        'EMI',
        'Subscriptions',
        'Mess/Canteen',
        'Education',
        'Salary/Income',
        'Other',
      ],
    },
    sourceDescription: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

categoryRuleSchema.index({ userId: 1, pattern: 1 }, { unique: true });

export const CategoryRule = mongoose.model('CategoryRule', categoryRuleSchema);
