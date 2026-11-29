import React, { useState } from 'react';
import { Plus, ArrowRight, CheckCircle2, AlertTriangle } from 'lucide-react';
import type {
  BudgetExpense,
  BudgetSummary,
  CurrencyCode,
  ExpenseCategory,
  Trip,
} from '../types/trip';
import { convertCurrency, formatMoney } from '../utils/tripLogic';

interface BudgetViewProps {
  trip: Trip;
  budget: BudgetSummary;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onUpdateBudgetCap: (capUsd: number) => void;
  onAddExpense: (expense: Omit<BudgetExpense, 'id'>) => void;
}

const CATEGORIES: ExpenseCategory[] = [
  'Flights',
  'Stays',
  'Food',
  'Activities',
  'Gear & Shopping',
  'Transit',
];

export const BudgetView: React.FC<BudgetViewProps> = ({
  trip,
  budget,
  onChangeCurrency,
  onUpdateBudgetCap,
  onAddExpense,
}) => {
  const [editingCap, setEditingCap] = useState(false);
  const [capInput, setCapInput] = useState(
    String(Math.round(convertCurrency(trip.budgetCapUsd, 'USD', trip.displayCurrency)))
  );

  const [showAddForm, setShowAddForm] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Food');
  const [expAmountDisplay, setExpAmountDisplay] = useState('45');
  const [expPaidBy, setExpPaidBy] = useState(trip.companions[0]?.name ?? 'Alshu');
  const [expStatus, setExpStatus] = useState<'Planned' | 'Actual'>('Actual');

  const handleSaveCap = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Math.max(100, Number(capInput) || 1000);
    const capUsd = convertCurrency(numeric, trip.displayCurrency, 'USD');
    onUpdateBudgetCap(Math.round(capUsd));
    setEditingCap(false);
  };

  const handleAddExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim()) return;
    const rawAmt = Math.max(0, Number(expAmountDisplay) || 0);
    const usdAmt = convertCurrency(rawAmt, trip.displayCurrency, 'USD');
    onAddExpense({
      title: expTitle.trim(),
      category: expCategory,
      plannedUsd: usdAmt,
      actualUsd: expStatus === 'Actual' ? usdAmt : 0,
      paidBy: expPaidBy,
      splitAmong: trip.companions.map((c) => c.name),
      status: expStatus,
    });
    setExpTitle('');
    setShowAddForm(false);
  };

  const capProgressPct =
    budget.budgetCapUsd <= 0
      ? 0
      : Math.min(100, Math.round((budget.totalActualUsd / budget.budgetCapUsd) * 100));

  return (
    <div className="space-y-8 pb-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EBEBEB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#222222] tracking-tight">
            Multi-Currency Budget &amp; Split Tracker
          </h1>
          <p className="text-sm text-[#717171] mt-1">
            Planned vs. actual spend, gear purchase sync, and automatic companion settle-up.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Display currency"
            value={trip.displayCurrency}
            onChange={(e) => {
              const nextCur = e.target.value as CurrencyCode;
              onChangeCurrency(nextCur);
              setCapInput(
                String(Math.round(convertCurrency(trip.budgetCapUsd, 'USD', nextCur)))
              );
            }}
            className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-xs font-semibold text-[#222222] cursor-pointer"
          >
            <option value="USD">USD ($)</option>
            <option value="MYR">MYR (RM)</option>
            <option value="INR">INR (₹)</option>
            <option value="SGD">SGD (S$)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </select>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#222222] text-white text-xs font-semibold hover:bg-black cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Expense
          </button>
        </div>
      </div>

      {/* Top Budget Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#EBEBEB] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#717171]">Group Budget Cap</p>
            <button
              type="button"
              onClick={() => {
                setCapInput(
                  String(
                    Math.round(
                      convertCurrency(trip.budgetCapUsd, 'USD', trip.displayCurrency)
                    )
                  )
                );
                setEditingCap((prev) => !prev);
              }}
              className="text-xs font-semibold text-[#FF385C] hover:underline cursor-pointer"
            >
              {editingCap ? 'Close' : 'Edit'}
            </button>
          </div>
          {editingCap ? (
            <form onSubmit={handleSaveCap} className="flex items-center gap-2 mt-2">
              <input
                type="number"
                min="100"
                value={capInput}
                onChange={(e) => setCapInput(e.target.value)}
                className="w-full px-2.5 py-1 rounded-lg border border-[#EBEBEB] font-mono-tabular text-sm"
              />
              <button
                type="submit"
                className="px-3 py-1 rounded-lg bg-[#222222] text-white text-xs font-semibold cursor-pointer"
              >
                Save
              </button>
            </form>
          ) : (
            <p className="font-mono-tabular text-2xl font-bold text-[#222222] mt-1">
              {formatMoney(budget.budgetCapUsd, trip.displayCurrency)}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[#EBEBEB] bg-white p-4">
          <p className="text-xs text-[#717171]">Actual Spent</p>
          <p className="font-mono-tabular text-2xl font-bold text-[#222222] mt-1">
            {formatMoney(budget.totalActualUsd, trip.displayCurrency)}
          </p>
          <p className="text-xs text-[#717171] mt-1 font-mono-tabular">
            Planned total: {formatMoney(budget.totalPlannedUsd, trip.displayCurrency)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EBEBEB] bg-white p-4">
          <p className="text-xs text-[#717171]">Remaining Headroom</p>
          <p
            className={`font-mono-tabular text-2xl font-bold mt-1 flex items-center gap-1.5 ${
              budget.overBudget ? 'text-[#FF385C]' : 'text-[#008A05]'
            }`}
          >
            {budget.overBudget ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
            {formatMoney(budget.remainingUsd, trip.displayCurrency)}
          </p>
          <div className="w-full h-1.5 rounded-full bg-[#F7F7F7] overflow-hidden mt-2">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${capProgressPct}%`,
                backgroundColor: budget.overBudget ? '#FF385C' : '#222222',
              }}
            />
          </div>
        </div>
      </section>

      {/* Log Expense Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddExpenseSubmit}
          className="rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-[#222222]">
            Log Expense (in {trip.displayCurrency})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Expense description"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            />
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              required
              placeholder={`Amount (${trip.displayCurrency})`}
              value={expAmountDisplay}
              onChange={(e) => setExpAmountDisplay(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            />
            <div className="flex gap-2">
              <select
                aria-label="Paid by"
                value={expPaidBy}
                onChange={(e) => setExpPaidBy(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
              >
                {trip.companions.map((c) => (
                  <option key={c.id} value={c.name}>
                    Paid by {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Expense status"
                value={expStatus}
                onChange={(e) => setExpStatus(e.target.value as 'Planned' | 'Actual')}
                className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
              >
                <option value="Actual">Actual</option>
                <option value="Planned">Planned</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-xs font-semibold text-[#717171] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl bg-[#FF385C] text-white text-xs font-semibold cursor-pointer"
            >
              Save Expense
            </button>
          </div>
        </form>
      )}

      {/* Category Progress + Settle-Up Calculator */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-[#EBEBEB] bg-white p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-[#222222]">
            Category Breakdown (Actual vs. Planned)
          </h2>
          <div className="space-y-3">
            {CATEGORIES.map((cat) => {
              const { plannedUsd, actualUsd } = budget.categoryTotals[cat];
              const pct =
                plannedUsd <= 0
                  ? actualUsd > 0
                    ? 100
                    : 0
                  : Math.min(100, Math.round((actualUsd / plannedUsd) * 100));
              return (
                <div key={cat}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[#222222]">{cat}</span>
                    <span className="font-mono-tabular text-[#717171]">
                      <strong className="text-[#222222]">
                        {formatMoney(actualUsd, trip.displayCurrency)}
                      </strong>{' '}
                      / {formatMoney(plannedUsd, trip.displayCurrency)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#F7F7F7] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#222222] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Per-Person Split & Settle-Up */}
        <div className="lg:col-span-5 rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#222222]">
              Per-Person Split &amp; Settle-Up
            </h2>
            <p className="text-xs text-[#717171] mt-0.5">
              Equal split across {trip.companions.length} companions on actual spend.
            </p>
          </div>

          <div className="space-y-2">
            {budget.companionBalances.map((bal) => (
              <div
                key={bal.name}
                className="flex items-center justify-between text-xs bg-white border border-[#EBEBEB] rounded-xl px-3 py-2"
              >
                <div>
                  <p className="font-semibold text-[#222222]">{bal.name}</p>
                  <p className="text-[#717171] font-mono-tabular">
                    Paid {formatMoney(bal.paidUsd, trip.displayCurrency)}
                  </p>
                </div>
                <span
                  className={`font-mono-tabular font-semibold ${
                    bal.netUsd >= 0 ? 'text-[#008A05]' : 'text-[#FF385C]'
                  }`}
                >
                  {bal.netUsd >= 0 ? '+' : ''}
                  {formatMoney(bal.netUsd, trip.displayCurrency)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#EBEBEB] space-y-2">
            <p className="text-xs font-semibold text-[#222222]">Recommended Transfers</p>
            {budget.settlements.length === 0 ? (
              <p className="text-xs text-[#717171]">Everyone is settled up.</p>
            ) : (
              budget.settlements.map((s, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-xs bg-white border border-[#EBEBEB] rounded-xl px-3 py-2"
                >
                  <span className="font-medium text-[#222222] inline-flex items-center gap-1.5">
                    {s.from} <ArrowRight className="w-3 h-3 text-[#717171]" /> {s.to}
                  </span>
                  <span className="font-mono-tabular font-bold text-[#FF385C]">
                    {formatMoney(s.amountUsd, trip.displayCurrency)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Planned vs Actual Ledger Table */}
      <section className="rounded-2xl border border-[#EBEBEB] bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EBEBEB] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#222222]">
            Planned vs. Actual Ledger
          </h2>
          <span className="text-xs text-[#717171] font-mono-tabular">
            {trip.expenses.length} entries
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#EBEBEB] text-xs text-[#717171] bg-[#F7F7F7]/60">
                <th className="py-2.5 px-4 font-medium">Item</th>
                <th className="py-2.5 px-3 font-medium">Category</th>
                <th className="py-2.5 px-3 font-medium">Paid By</th>
                <th className="py-2.5 px-3 font-medium text-right">Planned</th>
                <th className="py-2.5 px-4 font-medium text-right">Actual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBEBEB]">
              {trip.expenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-[#F7F7F7]/40">
                  <td className="py-2.5 px-4 font-medium text-[#222222]">{exp.title}</td>
                  <td className="py-2.5 px-3 text-xs text-[#717171]">{exp.category}</td>
                  <td className="py-2.5 px-3 text-xs text-[#222222]">{exp.paidBy}</td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular text-xs text-[#717171]">
                    {formatMoney(exp.plannedUsd, trip.displayCurrency)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular text-xs font-semibold text-[#222222]">
                    {exp.actualUsd > 0
                      ? formatMoney(exp.actualUsd, trip.displayCurrency)
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
