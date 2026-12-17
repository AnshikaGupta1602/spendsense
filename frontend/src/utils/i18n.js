export const TRANSLATIONS = {
  en: {
    subtitle: 'Personal Finance Companion for India',
    trustPill: 'CSV Only • Never asks for Logins, PIN, CVV or OTP',
    deleteAll: 'Delete All My Data',
    logout: 'Log Out',
    tabs: {
      upload: 'Upload & Consent',
      dashboard: 'Reports & Transactions',
      budgetsGoals: 'Budgets & Goals',
      mode: 'Mode Hub',
      tipsChat: 'AI Tips & Chat',
      reminders: 'Reminders',
    },
    disclaimer: 'General information, not financial or tax advice.',
    totalIncome: 'Total Income',
    totalSpending: 'Total Spending',
    netSavings: 'Net Savings',
    savingsRate: 'Savings Rate',
    exportPdf: 'Export Monthly Report (PDF)',
    topMerchants: 'Top Merchants',
    monthComparison: 'Month-to-Month Comparison',
    smartDetection: 'Smart Detection & Alerts',
    healthScore: 'Financial Health Score',
    safeToSpend: 'Safe to Spend / Day',
  },
  hi: {
    subtitle: 'भारत के लिए पर्सनल फाइनेंस साथी',
    trustPill: 'केवल CSV • कभी लॉगिन, PIN, CVV या OTP नहीं मांगता',
    deleteAll: 'मेरा सारा डेटा हटाएं',
    logout: 'लॉग आउट',
    tabs: {
      upload: 'अपलोड और सहमति',
      dashboard: 'रिपोर्ट और लेन-देन',
      budgetsGoals: 'बजट और लक्ष्य',
      mode: 'मोड हब',
      tipsChat: 'AI टिप्स और चैट',
      reminders: 'रिमाइंडर',
    },
    disclaimer: 'सामान्य जानकारी, वित्तीय या कर सलाह नहीं।',
    totalIncome: 'कुल आय',
    totalSpending: 'कुल खर्च',
    netSavings: 'कुल बचत',
    savingsRate: 'बचत दर',
    exportPdf: 'मासिक रिपोर्ट PDF में सेव करें',
    topMerchants: 'शीर्ष मर्चेंट्स',
    monthComparison: 'मासिक तुलना',
    smartDetection: 'स्मार्ट अलर्ट और सब्सक्रिप्शन',
    healthScore: 'वित्तीय स्वास्थ्य स्कोर',
    safeToSpend: 'प्रतिदिन सुरक्षित खर्च',
  },
};

export function t(lang, key) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const parts = key.split('.');
  let cur = dict;
  for (const p of parts) {
    cur = cur?.[p];
  }
  return cur || key;
}
