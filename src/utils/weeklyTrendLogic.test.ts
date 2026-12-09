import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSevenDayIncomeSeries,
  createSampleSevenDayHistory,
  formatShortRupiahAxis,
  shiftDateKey,
} from './weeklyTrendLogic';

test('shiftDateKey handles month boundaries safely', () => {
  assert.equal(shiftDateKey('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftDateKey('2026-12-08', -6), '2026-12-02');
});

test('formatShortRupiahAxis formats axis ticks compactly', () => {
  assert.equal(formatShortRupiahAxis(0), 'Rp0');
  assert.equal(formatShortRupiahAxis(150000), 'Rp150rb');
  assert.equal(formatShortRupiahAxis(1500000), 'Rp1.5jt');
});

test('buildSevenDayIncomeSeries builds 7 consecutive days, merges live today finance, and calculates summary', () => {
  const today = '2026-12-08';
  const history = [
    { dateKey: '2026-12-06', grossIncome: 190000, totalExpenses: 35000, netProfit: 155000, dailyTarget: 150000 },
    { dateKey: '2026-12-07', grossIncome: 140000, totalExpenses: 30000, netProfit: 110000, dailyTarget: 150000 },
    // Out-of-window entry should be ignored
    { dateKey: '2026-11-20', grossIncome: 300000, totalExpenses: 50000, netProfit: 250000, dailyTarget: 150000 },
  ];

  const currentFinance = {
    dateKey: today,
    grossIncome: 200000,
    fuelCost: 20000,
    foodCost: 15000,
    parkingCost: 5000,
    dailyTarget: 150000,
    codCash: 100000,
    codDeposit: 50000,
  };

  const summary = buildSevenDayIncomeSeries({
    todayDateKey: today,
    currentFinance,
    historyEntries: history,
  });

  assert.equal(summary.points.length, 7);
  assert.equal(summary.points[0].dateKey, '2026-12-02');
  assert.equal(summary.points[6].dateKey, '2026-12-08');
  assert.equal(summary.points[6].isToday, true);
  assert.equal(summary.points[6].shortDay, 'Hari Ini');
  assert.equal(summary.points[6].netProfit, 160000);
  assert.equal(summary.totalGross7Days, 190000 + 140000 + 200000);
  assert.equal(summary.totalNet7Days, 155000 + 110000 + 160000);
  assert.equal(summary.daysWithData, 3);
  assert.equal(summary.daysMetTarget, 2);
  assert.equal(summary.bestDayNet, 160000);
});

test('createSampleSevenDayHistory generates 6 prior days with net profits', () => {
  const sample = createSampleSevenDayHistory('2026-12-08', 150000);
  assert.equal(sample.length, 6);
  assert.equal(sample[0].dateKey, '2026-12-02');
  assert.equal(sample[5].dateKey, '2026-12-07');
  assert.ok(sample.every((d) => d.netProfit === d.grossIncome - d.totalExpenses));
});
