import { decryptText } from './cryptoService.js';

const NEEDS_CATEGORIES = new Set(['Rent', 'Mess/Canteen', 'Education', 'EMI']);

export function normalizeMerchant(description) {
  const raw = String(description || '')
    .toUpperCase()
    .replace(/^(UPI|IMPS|NEFT|RTGS|POS|ATM|ACH|NACH)[-/:\s]+/g, '')
    .replace(/\b\d{4,}\b/g, '')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = raw
    .split(' ')
    .filter((w) => w.length > 1 && !['PAY', 'UPI', 'OKICICI', 'OKHDFCBANK', 'OKAXIS', 'YBL', 'AXL', 'IBL'].includes(w));

  return words.slice(0, 2).join(' ') || raw.slice(0, 24) || 'UNKNOWN';
}

export function buildSummary(rawTxs) {
  const txs = rawTxs.map((t) => ({
    ...t,
    description: decryptText(t.description),
    aiReason: decryptText(t.aiReason),
  }));

  let totalIncome = 0;
  let totalExpense = 0;
  let unclearCount = 0;
  const categoryMap = new Map();
  const monthlyMap = new Map();
  const monthlyCategoryMap = new Map(); // monthKey -> Map(category -> amount)
  const merchantMap = new Map();
  const balanceSeries = [];

  for (const tx of txs) {
    if (tx.isUnclear) unclearCount++;

    const d = new Date(tx.date);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthLabel = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

    if (!monthlyMap.has(monthKey)) {
      monthlyMap.set(monthKey, { monthKey, month: monthLabel, income: 0, expense: 0 });
    }
    const mEntry = monthlyMap.get(monthKey);

    if (tx.type === 'credit') {
      totalIncome += tx.amount;
      mEntry.income += tx.amount;
    } else {
      totalExpense += tx.amount;
      mEntry.expense += tx.amount;

      const cat = tx.category || 'Other';
      categoryMap.set(cat, (categoryMap.get(cat) || 0) + tx.amount);

      if (!monthlyCategoryMap.has(monthKey)) {
        monthlyCategoryMap.set(monthKey, new Map());
      }
      const mc = monthlyCategoryMap.get(monthKey);
      mc.set(cat, (mc.get(cat) || 0) + tx.amount);

      const merchant = normalizeMerchant(tx.description);
      const prevM = merchantMap.get(merchant) || { merchant, amount: 0, count: 0, category: cat };
      prevM.amount += tx.amount;
      prevM.count += 1;
      merchantMap.set(merchant, prevM);
    }

    if (tx.balance !== null && tx.balance !== undefined) {
      balanceSeries.push({
        date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        balance: Math.round(tx.balance),
      });
    }
  }

  const netSavings = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 100) : 0;

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, amount]) => ({
      category,
      amount: Math.round(amount),
      percentage: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const sortedMonthlyKeys = Array.from(monthlyMap.keys()).sort();
  const monthlyTrend = sortedMonthlyKeys.map((k) => {
    const m = monthlyMap.get(k);
    return {
      monthKey: m.monthKey,
      month: m.month,
      income: Math.round(m.income),
      expense: Math.round(m.expense),
      savings: Math.round(m.income - m.expense),
    };
  });

  const topMerchants = Array.from(merchantMap.values())
    .map((m) => ({ ...m, amount: Math.round(m.amount) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);

  // Month-to-month comparison
  let monthOverMonth = null;
  if (sortedMonthlyKeys.length >= 2) {
    const prevKey = sortedMonthlyKeys[sortedMonthlyKeys.length - 2];
    const currKey = sortedMonthlyKeys[sortedMonthlyKeys.length - 1];
    const prevM = monthlyMap.get(prevKey);
    const currM = monthlyMap.get(currKey);

    const expenseChangePct =
      prevM.expense > 0 ? Math.round(((currM.expense - prevM.expense) / prevM.expense) * 100) : null;
    const incomeChangePct =
      prevM.income > 0 ? Math.round(((currM.income - prevM.income) / prevM.income) * 100) : null;

    const prevCats = monthlyCategoryMap.get(prevKey) || new Map();
    const currCats = monthlyCategoryMap.get(currKey) || new Map();
    const allCats = new Set([...prevCats.keys(), ...currCats.keys()]);

    const categoryComparisons = [];
    for (const cat of allCats) {
      const prevVal = Math.round(prevCats.get(cat) || 0);
      const currVal = Math.round(currCats.get(cat) || 0);
      if (prevVal === 0 && currVal === 0) continue;
      const changePct = prevVal > 0 ? Math.round(((currVal - prevVal) / prevVal) * 100) : null;
      let message = `${cat}: ₹${currVal.toLocaleString('en-IN')}`;
      if (changePct !== null) {
        if (changePct > 0) message = `${cat} is up ${changePct}%`;
        else if (changePct < 0) message = `${cat} is down ${Math.abs(changePct)}%`;
        else message = `${cat} is unchanged`;
      }
      categoryComparisons.push({
        category: cat,
        previous: prevVal,
        current: currVal,
        changePct,
        message,
      });
    }
    categoryComparisons.sort((a, b) => Math.abs(b.changePct || 0) - Math.abs(a.changePct || 0));

    monthOverMonth = {
      previousMonth: prevM.month,
      currentMonth: currM.month,
      previousExpense: Math.round(prevM.expense),
      currentExpense: Math.round(currM.expense),
      expenseChangePct,
      incomeChangePct,
      categoryComparisons,
    };
  }

  return {
    transactionCount: txs.length,
    totalIncome: Math.round(totalIncome),
    totalExpense: Math.round(totalExpense),
    netSavings: Math.round(netSavings),
    savingsRate,
    unclearCount,
    categoryBreakdown,
    monthlyTrend,
    balanceSeries: balanceSeries.slice(-30),
    topMerchants,
    monthOverMonth,
  };
}

export function detectSmartInsights(rawTxs, budgets = [], now = new Date()) {
  const txs = rawTxs.map((t) => ({
    ...t,
    description: decryptText(t.description),
  }));
  const debits = txs.filter((t) => t.type === 'debit');

  // 1. Recurring payments & subscriptions
  const merchantGroups = new Map();
  for (const tx of debits) {
    const key = normalizeMerchant(tx.description);
    const list = merchantGroups.get(key) || [];
    list.push(tx);
    merchantGroups.set(key, list);
  }

  const recurring = [];
  for (const [merchant, list] of merchantGroups.entries()) {
    const months = new Set(
      list.map((t) => {
        const d = new Date(t.date);
        return `${d.getFullYear()}-${d.getMonth()}`;
      })
    );
    const isSubOrEmi = list.some((t) => t.category === 'Subscriptions' || t.category === 'EMI');
    if (months.size >= 2 || (isSubOrEmi && list.length >= 1)) {
      const avgAmount = Math.round(list.reduce((s, t) => s + t.amount, 0) / list.length);
      recurring.push({
        merchant,
        category: list[0].category || 'Subscriptions',
        averageAmount: avgAmount,
        occurrences: list.length,
        monthsCount: months.size,
      });
    }
  }
  recurring.sort((a, b) => b.averageAmount - a.averageAmount);
  const recurringMonthlyTotal = recurring.reduce((s, r) => s + r.averageAmount, 0);

  // 2. Anomaly alerts (duplicate charges within 48h & unusual spikes)
  const anomalies = [];
  const sortedDebits = [...debits].sort((a, b) => new Date(a.date) - new Date(b.date));
  for (let i = 1; i < sortedDebits.length; i++) {
    const prev = sortedDebits[i - 1];
    const curr = sortedDebits[i];
    const diffDays = (new Date(curr.date) - new Date(prev.date)) / (1000 * 60 * 60 * 24);
    if (
      diffDays <= 2 &&
      Math.abs(curr.amount - prev.amount) < 0.01 &&
      normalizeMerchant(curr.description) === normalizeMerchant(prev.description)
    ) {
      anomalies.push({
        type: 'duplicate',
        description: curr.description,
        amount: Math.round(curr.amount),
        date: curr.date,
        message: `Possible duplicate charge of ₹${Math.round(curr.amount).toLocaleString('en-IN')} at ${normalizeMerchant(curr.description)} within ${Math.max(1, Math.round(diffDays))} day(s).`,
      });
    }
  }

  const catStats = new Map();
  for (const tx of debits) {
    const arr = catStats.get(tx.category) || [];
    arr.push(tx.amount);
    catStats.set(tx.category, arr);
  }
  for (const tx of debits) {
    const arr = catStats.get(tx.category) || [];
    if (arr.length < 3) continue;
    const avg = arr.reduce((s, a) => s + a, 0) / arr.length;
    if (tx.amount > avg * 2.5 && tx.amount >= 500) {
      anomalies.push({
        type: 'spike',
        description: tx.description,
        amount: Math.round(tx.amount),
        date: tx.date,
        message: `Unusual ${tx.category} spend of ₹${Math.round(tx.amount).toLocaleString('en-IN')} (avg is ₹${Math.round(avg).toLocaleString('en-IN')}).`,
      });
    }
  }

  // 3. Runway ("Money may run out by date X") & Safe-to-spend-per-day
  const totalBudget = budgets.reduce((s, b) => s + (b.monthlyLimit || 0), 0);
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeftInMonth = Math.max(1, daysInMonth - now.getDate() + 1);

  let currentMonthSpend = 0;
  let currentMonthIncome = 0;
  let latestBalance = null;
  let latestDate = null;

  for (const tx of txs) {
    const d = new Date(tx.date);
    const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (mk === currentMonthKey) {
      if (tx.type === 'debit') currentMonthSpend += tx.amount;
      else currentMonthIncome += tx.amount;
    }
    if (tx.balance !== null && tx.balance !== undefined) {
      if (!latestDate || d >= latestDate) {
        latestDate = d;
        latestBalance = tx.balance;
      }
    }
  }

  // Fallback to latest month in dataset if current calendar month has no txs
  let referenceExpense = currentMonthSpend;
  let referenceIncome = currentMonthIncome;
  if (currentMonthSpend === 0 && debits.length > 0) {
    const monthTotals = new Map();
    const incomeTotals = new Map();
    for (const tx of txs) {
      const d = new Date(tx.date);
      const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (tx.type === 'debit') monthTotals.set(mk, (monthTotals.get(mk) || 0) + tx.amount);
      else incomeTotals.set(mk, (incomeTotals.get(mk) || 0) + tx.amount);
    }
    const lastMk = Array.from(monthTotals.keys()).sort().pop();
    if (lastMk) {
      referenceExpense = monthTotals.get(lastMk) || 0;
      referenceIncome = incomeTotals.get(lastMk) || 0;
    }
  }

  const dailyBurnRate = referenceExpense > 0 ? Math.round(referenceExpense / Math.max(1, now.getDate())) : 0;
  const availablePool = totalBudget > 0 ? totalBudget - currentMonthSpend : Math.max(0, referenceIncome - currentMonthSpend);
  const safeToSpendPerDay = Math.max(0, Math.round(availablePool / daysLeftInMonth));

  let runwayWarning = null;
  const effectiveBalance = latestBalance !== null ? latestBalance : Math.max(0, referenceIncome - referenceExpense);
  if (effectiveBalance > 0 && dailyBurnRate > 0) {
    const daysRemaining = Math.floor(effectiveBalance / dailyBurnRate);
    if (daysRemaining <= 45) {
      const runOut = new Date(now);
      runOut.setDate(runOut.getDate() + daysRemaining);
      runwayWarning = {
        daysRemaining,
        runOutDate: runOut.toISOString().slice(0, 10),
        dailyBurnRate,
        currentBalance: Math.round(effectiveBalance),
        message: `At ₹${dailyBurnRate.toLocaleString('en-IN')}/day, your current balance (₹${Math.round(effectiveBalance).toLocaleString('en-IN')}) may run out by ${runOut.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.`,
      };
    }
  }

  return {
    recurring,
    recurringMonthlyTotal: Math.round(recurringMonthlyTotal),
    anomalies: anomalies.slice(0, 10),
    safeToSpendPerDay,
    daysLeftInMonth,
    dailyBurnRate,
    runwayWarning,
  };
}

export function computeFinancialHealth(summary, txs, goals = []) {
  const { totalIncome, savingsRate, monthlyTrend } = summary;
  const monthCount = Math.max(1, monthlyTrend.length);

  const totalEmi = txs
    .filter((t) => t.type === 'debit' && t.category === 'EMI')
    .reduce((s, t) => s + t.amount, 0);
  const emiRatio = totalIncome > 0 ? totalEmi / totalIncome : 0;

  const avgMonthlyExpense = summary.totalExpense / monthCount;
  const emergencyGoalSaved = goals
    .filter((g) => String(g.category || '').toLowerCase().includes('emergency') || decryptText(g.title).toLowerCase().includes('emergency'))
    .reduce((s, g) => s + (g.currentAmount || 0), 0);
  const emergencyCorpus = emergencyGoalSaved > 0 ? emergencyGoalSaved : Math.max(0, summary.netSavings);
  const emergencyMonths = avgMonthlyExpense > 0 ? Number((emergencyCorpus / avgMonthlyExpense).toFixed(1)) : 0;

  let savingsRateScore = 5;
  if (savingsRate >= 30) savingsRateScore = 40;
  else if (savingsRate >= 20) savingsRateScore = 32;
  else if (savingsRate >= 10) savingsRateScore = 22;
  else if (savingsRate > 0) savingsRateScore = 12;

  let emiBurdenScore = 30;
  if (emiRatio > 0.45) emiBurdenScore = 0;
  else if (emiRatio > 0.3) emiBurdenScore = 12;
  else if (emiRatio > 0.15) emiBurdenScore = 22;

  let emergencyFundScore = 0;
  if (emergencyMonths >= 6) emergencyFundScore = 30;
  else if (emergencyMonths >= 3) emergencyFundScore = 22;
  else if (emergencyMonths >= 1) emergencyFundScore = 12;
  else if (emergencyMonths > 0) emergencyFundScore = 5;

  const score = savingsRateScore + emiBurdenScore + emergencyFundScore;

  return {
    score,
    emergencyMonths,
    emergencyCorpus: Math.round(emergencyCorpus),
    avgMonthlyExpense: Math.round(avgMonthlyExpense),
    emiPct: Math.round(emiRatio * 100),
    breakdown: {
      savingsRateScore,
      emiBurdenScore,
      emergencyFundScore,
    },
  };
}

export function computeModeInsights(rawTxs, mode = 'student') {
  const txs = rawTxs.map((t) => ({
    ...t,
    description: decryptText(t.description),
  }));

  let totalIncome = 0;
  let totalExpense = 0;
  let needsSpend = 0;
  let wantsSpend = 0;
  let messCanteenSpend = 0;
  let weekendSpend = 0;
  let weekdaySpend = 0;

  const studentIncomeSources = {
    Parents: 0,
    Stipend: 0,
    Tutoring: 0,
    Other: 0,
  };

  const monthlyIncomeMap = new Map();

  for (const tx of txs) {
    const d = new Date(tx.date);
    const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

    if (tx.type === 'credit') {
      totalIncome += tx.amount;
      monthlyIncomeMap.set(mk, (monthlyIncomeMap.get(mk) || 0) + tx.amount);

      const desc = tx.description.toLowerCase();
      if (desc.includes('parent') || desc.includes('mom') || desc.includes('dad') || desc.includes('allowance') || desc.includes('pocket')) {
        studentIncomeSources.Parents += tx.amount;
      } else if (desc.includes('stipend') || desc.includes('intern') || desc.includes('scholarship')) {
        studentIncomeSources.Stipend += tx.amount;
      } else if (desc.includes('tutor') || desc.includes('tuition') || desc.includes('class')) {
        studentIncomeSources.Tutoring += tx.amount;
      } else {
        studentIncomeSources.Other += tx.amount;
      }
    } else {
      totalExpense += tx.amount;
      if (NEEDS_CATEGORIES.has(tx.category)) needsSpend += tx.amount;
      else wantsSpend += tx.amount;

      if (tx.category === 'Mess/Canteen') messCanteenSpend += tx.amount;

      const day = d.getDay();
      if (day === 0 || day === 6) weekendSpend += tx.amount;
      else weekdaySpend += tx.amount;
    }
  }

  const netSavings = Math.max(0, totalIncome - totalExpense);

  if (mode === 'student') {
    const totalW = weekendSpend + weekdaySpend;
    return {
      mode: 'student',
      incomeSources: Object.entries(studentIncomeSources).map(([source, amount]) => ({
        source,
        amount: Math.round(amount),
      })),
      split: {
        needs: Math.round(needsSpend),
        wants: Math.round(wantsSpend),
        savings: Math.round(netSavings),
      },
      messCanteenSpend: Math.round(messCanteenSpend),
      weekendSpend: Math.round(weekendSpend),
      weekdaySpend: Math.round(weekdaySpend),
      weekendSharePct: totalW > 0 ? Math.round((weekendSpend / totalW) * 100) : 0,
    };
  }

  if (mode === 'first_job') {
    const monthCount = Math.max(1, monthlyIncomeMap.size);
    const avgMonthlyIncome = Math.round(totalIncome / monthCount);
    const avgMonthlyExpense = Math.round(totalExpense / monthCount);
    const actualNeedsPct = totalIncome > 0 ? Math.round((needsSpend / totalIncome) * 100) : 0;
    const actualWantsPct = totalIncome > 0 ? Math.round((wantsSpend / totalIncome) * 100) : 0;
    const actualSavingsPct = totalIncome > 0 ? Math.max(0, 100 - actualNeedsPct - actualWantsPct) : 0;

    return {
      mode: 'first_job',
      avgMonthlyIncome,
      recommended503020: {
        needs: Math.round(avgMonthlyIncome * 0.5),
        wants: Math.round(avgMonthlyIncome * 0.3),
        savings: Math.round(avgMonthlyIncome * 0.2),
      },
      actualPct: {
        needs: actualNeedsPct,
        wants: actualWantsPct,
        savings: actualSavingsPct,
      },
      emergencyPlan: {
        threeMonthTarget: avgMonthlyExpense * 3,
        sixMonthTarget: avgMonthlyExpense * 6,
      },
    };
  }

  // Freelancer mode
  const last6Months = Array.from(monthlyIncomeMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([monthKey, amount]) => ({ monthKey, amount: Math.round(amount) }));

  const amounts = last6Months.map((m) => m.amount);
  const sixMonthAvgIncome = amounts.length
    ? Math.round(amounts.reduce((s, a) => s + a, 0) / amounts.length)
    : 0;
  const minMonthlyIncome = amounts.length ? Math.min(...amounts) : 0;
  const maxMonthlyIncome = amounts.length ? Math.max(...amounts) : 0;
  const projectedAnnualIncome = sixMonthAvgIncome * 12;

  // Simplified 44ADA (50% presumptive profit) + rough New Regime slab estimate
  const presumptiveTaxable = projectedAnnualIncome * 0.5;
  let estimatedAnnualTax = 0;
  if (presumptiveTaxable > 700000) {
    estimatedAnnualTax = Math.round((presumptiveTaxable - 300000) * 0.1);
  }

  const autoSetAsidePct = projectedAnnualIncome > 1000000 ? 25 : 15;
  const latestCredit = [...txs].reverse().find((t) => t.type === 'credit');
  const recommendedSetAsideLatest = latestCredit
    ? Math.round((latestCredit.amount * autoSetAsidePct) / 100)
    : 0;

  return {
    mode: 'freelancer',
    last6Months,
    sixMonthAvgIncome,
    minMonthlyIncome,
    maxMonthlyIncome,
    projectedAnnualIncome,
    estimatedAnnualTax,
    autoSetAsidePct,
    recommendedSetAsideLatest,
    latestCreditAmount: latestCredit ? Math.round(latestCredit.amount) : 0,
    gstThreshold: 2000000,
    gstProgressPct: Math.min(100, Math.round((projectedAnnualIncome / 2000000) * 100)),
    advanceTaxSchedule: [
      { dueDate: '15 June', cumulativePct: 15, amount: Math.round(estimatedAnnualTax * 0.15) },
      { dueDate: '15 September', cumulativePct: 45, amount: Math.round(estimatedAnnualTax * 0.45) },
      { dueDate: '15 December', cumulativePct: 75, amount: Math.round(estimatedAnnualTax * 0.75) },
      { dueDate: '15 March', cumulativePct: 100, amount: estimatedAnnualTax },
    ],
  };
}
