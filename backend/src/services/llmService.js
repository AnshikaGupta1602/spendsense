const ALLOWED_CATEGORIES = [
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
];

async function callLLMJson(prompt) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (geminiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini API error: ${res.status}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty Gemini response');
    return { parsed: JSON.parse(text), provider: 'gemini' };
  }

  if (openaiKey) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are SpendSense AI, a personal finance assistant for Indian users. Always respond with valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.2,
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI API error: ${res.status}`);
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('Empty OpenAI response');
    return { parsed: JSON.parse(text), provider: 'openai' };
  }

  return null;
}

/**
 * Heuristic fallback for unclear Indian bank/UPI narrations when no LLM key is set.
 */
function fallbackClassify(tx) {
  const d = (tx.description || '').toLowerCase();
  if (tx.type === 'credit') {
    if (tx.amount >= 10000) {
      return {
        category: 'Salary/Income',
        reason: 'Large credit transfer likely representing a stipend, salary, or client payout.',
      };
    }
    return {
      category: 'Other',
      reason: 'Incoming UPI/bank transfer from a peer or split bill settlement.',
    };
  }

  if (/upi/.test(d) && tx.amount <= 250) {
    return {
      category: 'Food',
      reason: 'Small-ticket UPI debit typical of local chai, snacks, or street food.',
    };
  }
  if (/neft|imps|rtgs/.test(d) && tx.amount >= 5000) {
    return {
      category: 'Rent',
      reason: 'Large bank transfer (NEFT/IMPS) commonly used for rent or PG.',
    };
  }
  return {
    category: 'Other',
    reason: 'General transfer without merchant keyword; categorized as Other.',
  };
}

/**
 * Classify unclear transactions using LLM API (with graceful fallback).
 */
export async function classifyUnclearTransactions(transactions) {
  if (!transactions.length) return { results: [], provider: 'none' };

  const batch = transactions.slice(0, 25).map((tx) => ({
    id: String(tx._id),
    description: tx.description,
    amount: tx.amount,
    type: tx.type,
  }));

  const prompt = `Classify these unclear Indian bank statement transactions into one of these exact categories:
${ALLOWED_CATEGORIES.join(', ')}

Return JSON in this exact shape:
{ "items": [ { "id": "...", "category": "...", "reason": "short 1-sentence explanation" } ] }

Transactions:
${JSON.stringify(batch)}`;

  try {
    const llm = await callLLMJson(prompt);
    if (llm?.parsed?.items) {
      return {
        results: llm.parsed.items.map((item) => ({
          id: item.id,
          category: ALLOWED_CATEGORIES.includes(item.category) ? item.category : 'Other',
          reason: item.reason || 'Classified by SpendSense AI.',
        })),
        provider: llm.provider,
      };
    }
  } catch (err) {
    console.warn('LLM classification fallback triggered:', err.message);
  }

  return {
    results: batch.map((tx) => ({
      id: tx.id,
      ...fallbackClassify(tx),
    })),
    provider: 'local-fallback',
  };
}

/**
 * Generate actionable, India-specific financial tips for Student / First-Job / Freelancer personas.
 */
export async function generatePersonalizedTips(summary, persona = 'student') {
  const personaLabels = {
    student: 'Indian college student managing pocket money, stipends, hostels/PG, and UPI spends',
    first_job: 'Indian first-job professional starting their career, managing rent, lifestyle creep, and early SIPs',
    freelancer: 'Indian freelancer managing irregular client payouts, GST/advance tax, and emergency runway',
  };

  const prompt = `You are SpendSense AI. Based on this user's financial summary (in INR ₹) and persona (${personaLabels[persona] || personaLabels.student}), generate 4 concise, practical, non-judgmental tips.
Return JSON:
{
  "tips": [
    { "title": "...", "detail": "...", "impact": "High | Medium | Quick Win" }
  ]
}

Summary:
${JSON.stringify({
    totalIncome: summary.totalIncome,
    totalExpense: summary.totalExpense,
    savingsRate: summary.savingsRate,
    topCategories: summary.categoryBreakdown?.slice(0, 5),
    unclearCount: summary.unclearCount,
  })}`;

  try {
    const llm = await callLLMJson(prompt);
    if (llm?.parsed?.tips?.length) {
      return { tips: llm.parsed.tips, provider: llm.provider };
    }
  } catch (err) {
    console.warn('LLM tips fallback triggered:', err.message);
  }

  // Deterministic data-backed fallback tips
  const tips = [];
  const topCat = summary.categoryBreakdown?.[0];

  if (summary.totalExpense > 0 && topCat) {
    tips.push({
      title: `Watch your #1 spend: ${topCat.category}`,
      detail: `You spent ₹${Math.round(topCat.amount).toLocaleString('en-IN')} on ${topCat.category} (${topCat.percentage}% of expenses). Trimming this by 15% frees up ₹${Math.round(topCat.amount * 0.15).toLocaleString('en-IN')} toward your goals.`,
      impact: 'High',
    });
  }

  if (persona === 'student') {
    tips.push({
      title: 'Cap daily UPI micro-spends with a ₹150/day rule',
      detail: 'Small ₹40–₹120 UPI payments for chai, snacks, and auto rides add up fast. Try moving a weekly allowance to a separate UPI Lite wallet.',
      impact: 'Quick Win',
    });
    tips.push({
      title: 'Use student discounts on tools & travel',
      detail: 'Verify your .edu.in / college ID for GitHub Student Pack, Spotify Student, and Notion Plus instead of paying full subscription rates.',
      impact: 'Medium',
    });
  } else if (persona === 'first_job') {
    tips.push({
      title: 'Automate a 20% payday SIP before spending',
      detail: `Your current savings rate is ${summary.savingsRate}%. Setting an auto-debit SIP on the 2nd of every month prevents lifestyle creep.`,
      impact: 'High',
    });
    tips.push({
      title: 'Build a 3-month emergency buffer first',
      detail: 'Keep 3 months of rent and essentials in a liquid fund or high-interest sweep-in FD before chasing aggressive equity returns.',
      impact: 'Medium',
    });
  } else {
    tips.push({
      title: 'Park 20–25% of every client payout for Taxes & GST',
      detail: 'Freelance income is irregular—set aside your estimated advance tax & Section 44ADA buffer in a separate savings account immediately on payout.',
      impact: 'High',
    });
    tips.push({
      title: 'Smooth out lean months with a 6-month runway',
      detail: 'Aim for 6 months of fixed expenses in liquid savings so delayed client invoices never disrupt your rent or SIPs.',
      impact: 'Medium',
    });
  }

  if (summary.unclearCount > 0) {
    tips.push({
      title: `Review ${summary.unclearCount} unclear UPI/bank entries`,
      detail: 'Click "Resolve Unclear with AI" on the Dashboard to classify vague UPI narrations so your monthly budget reports stay accurate.',
      impact: 'Quick Win',
    });
  } else {
    tips.push({
      title: 'Check recurring subscriptions quarterly',
      detail: 'Audit OTT, cloud, and SaaS auto-debits every 90 days and pause any service you used less than twice this month.',
      impact: 'Quick Win',
    });
  }

  return { tips: tips.slice(0, 3), provider: 'local-fallback' };
}

/**
 * "Chat with your money": answers natural language questions using the user's aggregated data and transactions.
 */
export async function answerMoneyQuestion(question, summary, decryptedTxs = [], smartInsights = {}) {
  const q = String(question || '').trim();
  if (!q) {
    return { answer: 'Please ask a question about your spending, income, categories, or savings.', provider: 'none' };
  }

  // Send only compact aggregated numbers + category totals (never PII) to LLM
  const contextPayload = {
    totalIncome: summary.totalIncome,
    totalExpense: summary.totalExpense,
    netSavings: summary.netSavings,
    savingsRate: summary.savingsRate,
    categoryBreakdown: summary.categoryBreakdown,
    monthlyTrend: summary.monthlyTrend,
    topMerchants: summary.topMerchants,
    monthOverMonth: summary.monthOverMonth,
    recurringMonthlyTotal: smartInsights.recurringMonthlyTotal || 0,
    safeToSpendPerDay: smartInsights.safeToSpendPerDay || 0,
  };

  try {
    const prompt = `You are SpendSense AI. Answer the user's question in 2-3 short, plain-language sentences using ONLY the JSON financial summary below (amounts in INR ₹). Never invent numbers.
Question: "${q}"
Financial Data: ${JSON.stringify(contextPayload)}
Return JSON: {"answer": "..."}`;

    const llmRes = await callLLMJson(prompt);
    if (llmRes?.parsed?.answer) {
      return {
        answer: llmRes.parsed.answer,
        provider: llmRes.provider,
        disclaimer: 'General information, not financial or tax advice.',
      };
    }
  } catch (err) {
    console.warn('LLM chat fallback triggered:', err.message);
  }

  // Deterministic query engine over the user's actual data
  const ql = q.toLowerCase();
  const fmt = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

  if (summary.transactionCount === 0) {
    return {
      answer: 'You have not uploaded any transactions yet. Upload a bank statement CSV or load sample data first!',
      provider: 'local-fallback',
      disclaimer: 'General information, not financial or tax advice.',
    };
  }

  // Check category match
  const matchedCat = ALLOWED_CATEGORIES.find((c) => ql.includes(c.toLowerCase()) || (c === 'Mess/Canteen' && (ql.includes('mess') || ql.includes('canteen'))));
  if (matchedCat) {
    const isLastMonth = ql.includes('last month') || ql.includes('previous month');
    if (isLastMonth && summary.monthlyTrend?.length >= 2) {
      const targetMonth = summary.monthlyTrend[summary.monthlyTrend.length - 2];
      const catSum = decryptedTxs
        .filter((t) => {
          const d = new Date(t.date);
          const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          return mk === targetMonth.monthKey && t.type === 'debit' && t.category === matchedCat;
        })
        .reduce((s, t) => s + t.amount, 0);
      return {
        answer: `In ${targetMonth.month}, you spent ${fmt(catSum)} on ${matchedCat}.`,
        provider: 'local-fallback',
        disclaimer: 'General information, not financial or tax advice.',
      };
    }

    const catInfo = summary.categoryBreakdown.find((c) => c.category === matchedCat);
    const amount = catInfo ? catInfo.amount : 0;
    const pct = catInfo ? catInfo.percentage : 0;
    return {
      answer: `You spent ${fmt(amount)} on ${matchedCat}, which is ${pct}% of your total spending (${fmt(summary.totalExpense)}).`,
      provider: 'local-fallback',
      disclaimer: 'General information, not financial or tax advice.',
    };
  }

  if (ql.includes('income') || ql.includes('earn') || ql.includes('salary') || ql.includes('stipend')) {
    return {
      answer: `Your total recorded income is ${fmt(summary.totalIncome)}, with net savings of ${fmt(summary.netSavings)} (${summary.savingsRate}% savings rate).`,
      provider: 'local-fallback',
      disclaimer: 'General information, not financial or tax advice.',
    };
  }

  if (ql.includes('save') || ql.includes('saving')) {
    return {
      answer: `Your net savings stand at ${fmt(summary.netSavings)} (${summary.savingsRate}% of your ${fmt(summary.totalIncome)} income). Your safe-to-spend-per-day is ${fmt(smartInsights.safeToSpendPerDay)}.`,
      provider: 'local-fallback',
      disclaimer: 'General information, not financial or tax advice.',
    };
  }

  if (ql.includes('subscription') || ql.includes('recurring')) {
    return {
      answer: `We detected ${smartInsights.recurring?.length || 0} recurring payments/subscriptions totaling about ${fmt(smartInsights.recurringMonthlyTotal)} per month.`,
      provider: 'local-fallback',
      disclaimer: 'General information, not financial or tax advice.',
    };
  }

  if (ql.includes('merchant') || ql.includes('most') || ql.includes('top') || ql.includes('where')) {
    const top = summary.topMerchants?.[0];
    if (top) {
      return {
        answer: `Your top merchant by spend is ${top.merchant} with ${fmt(top.amount)} across ${top.count} transaction(s), and your biggest category is ${summary.categoryBreakdown?.[0]?.category || 'Other'}.`,
        provider: 'local-fallback',
        disclaimer: 'General information, not financial or tax advice.',
      };
    }
  }

  return {
    answer: `Across ${summary.transactionCount} transactions, your total income is ${fmt(summary.totalIncome)}, total spending is ${fmt(summary.totalExpense)}, and net savings are ${fmt(summary.netSavings)} (${summary.savingsRate}%). Your top category is ${summary.categoryBreakdown?.[0]?.category || 'Other'} (${fmt(summary.categoryBreakdown?.[0]?.amount || 0)}).`,
    provider: 'local-fallback',
    disclaimer: 'General information, not financial or tax advice.',
  };
}
