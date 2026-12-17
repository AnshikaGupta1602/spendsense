# SpendSense

A privacy-first personal finance companion for Indian students, first-job professionals, and freelancers.

SpendSense turns uploaded bank statement CSV files into spending reports, savings goals, and actionable tips. **It never asks for bank login details, card numbers, CVV, PIN, OTP, or UPI PIN.**

## Tech Stack
- **Frontend:** React + Vite + Recharts
- **Backend:** Node.js + Express + `csv-parse` + `multer`
- **Database:** MongoDB + Mongoose
- **AI / LLM:** Gemini (`GEMINI_API_KEY`) or OpenAI (`OPENAI_API_KEY`) for unclear transaction classification and personalized tips, with a built-in deterministic fallback when no API key is set.

## Key Privacy & Parsing Features (DPDP Act 2023)
- **Consent Before Upload:** Explicit DPDP Act consent checkbox required before any statement is processed or saved.
- **PII Stripping:** Drops account holder name, address, email/phone, and full account numbers; keeps at most the last 4 digits of the account number.
- **Bank Formats & Column Mapping:** Auto-detects HDFC Bank, SBI Bank, and Standard CSVs (`Date, Description, Amount, Type Debit/Credit, Balance`), and provides an interactive column mapper for unknown CSV formats.
- **One-Click Erasure:** "Delete All My Data" button permanently wipes all transactions, goals, and consent logs.

## Running Locally
1. Ensure MongoDB is running locally on `mongodb://127.0.0.1:27017/spendsense` (or set `MONGODB_URI` in `backend/.env`).
2. Start the backend:
   ```bash
   cd backend
   npm run dev
   ```
3. Start the frontend:
   ```bash
   cd frontend
   npm run dev
   ```
4. Open `http://localhost:5173` in your browser.
