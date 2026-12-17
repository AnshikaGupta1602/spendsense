import mongoose from 'mongoose';

export const USER_MODES = ['student', 'first_job', 'freelancer'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    mode: {
      type: String,
      enum: USER_MODES,
      default: 'student',
    },
    language: {
      type: String,
      enum: ['en', 'hi'],
      default: 'en',
    },
    theme: {
      type: String,
      enum: ['light', 'dark'],
      default: 'light',
    },
  },
  {
    timestamps: true,
  }
);

export const User = mongoose.model('User', userSchema);
