import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ShopState } from '../types';
import {
  computeAnalyticsSeries,
  computeBusinessSummary,
  computePaymentBreakdown,
  formatINR,
} from '../lib/businessLogic';
import { AnimatedNumber, WordReveal } from './WordReveal';

interface AnalyticsViewProps {
  shopState: ShopState;
}

const PIE_COLORS: Record<string, string> = {
  upi: '#1D4ED8',
  cash: '#047857',
  card: '#6D28D9',
  udhaar: '#D97706',
};

export function AnalyticsView({ shopState }: AnalyticsViewProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const isDark = shopState.settings.theme === 'dark';

  const summary = useMemo(
    () => computeBusinessSummary(shopState),
    [shopState],
  );
  const series = useMemo(
    () => computeAnalyticsSeries(shopState.transactions, period),
    [shopState.transactions, period],
  );
  const paymentMix = useMemo(
    () => computePaymentBreakdown(shopState.transactions),
    [shopState.transactions],
  );

  const periodTotals = useMemo(() => {
    return series.reduce(
      (acc, b) => ({
        sales: acc.sales + b.sales,
        expenses: acc.expenses + b.expenses,
        net: acc.net + b.net,
        udhaarCollected: acc.udhaarCollected + b.udhaarCollected,
      }),
      { sales: 0, expenses: 0, net: 0, udhaarCollected: 0 },
    );
  }, [series]);

  const gridStroke = isDark ? '#263241' : '#E6E2D8';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#131B24' : '#FFFFFF',
    borderColor: isDark ? '#263241' : '#E6E2D8',
    borderRadius: '12px',
    fontSize: '12px',
    color: isDark ? '#F8FAFC' : '#111827',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <WordReveal
            as="h1"
            text="Business Analytics & Trends"
            className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white"
          />
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            All metrics and charts are calculated live from your saved shop records
          </p>
        </div>

        {/* Period Switcher */}
        <div
          role="group"
          aria-label="Analytics timeframe"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EA] dark:bg-[#1A2430] self-start sm:self-auto"
        >
          {(
            [
              { id: 'daily', label: 'Daily (7d)' },
              { id: 'weekly', label: 'Weekly (4w)' },
              { id: 'monthly', label: 'Monthly (6m)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                period === tab.id
                  ? 'bg-white dark:bg-slate-900 text-stone-900 dark:text-white shadow-xs'
                  : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Period Sales
          </span>
          <AnimatedNumber
            value={periodTotals.sales}
            className="mt-1.5 block font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400"
          />
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Period Expenses
          </span>
          <AnimatedNumber
            value={periodTotals.expenses}
            className="mt-1.5 block font-mono text-2xl font-bold text-red-600 dark:text-red-400"
          />
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Net Margin ({period})
          </span>
          <AnimatedNumber
            value={periodTotals.net}
            className="mt-1.5 block font-mono text-2xl font-bold text-blue-700 dark:text-blue-400"
          />
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Outstanding Udhaar
          </span>
          <AnimatedNumber
            value={summary.totalUdhaarOutstanding}
            className="mt-1.5 block font-mono text-2xl font-bold text-amber-700 dark:text-amber-400"
          />
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Main Revenue vs Expense Area Chart */}
        <section className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                Sales vs Expenses Trend
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Revenue inflow compared with recorded shop expenses
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-stone-600 dark:text-slate-300">
              <span>Sales (Emerald)</span>
              <span>Expenses (Coral)</span>
            </div>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart
                data={series}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#047857" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#047857" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#DC2626" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#DC2626" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={tickColor}
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke={tickColor}
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => formatINR(Number(value ?? 0))}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Sales"
                  stroke="#047857"
                  strokeWidth={2.5}
                  fill="url(#salesGrad)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses"
                  stroke="#DC2626"
                  strokeWidth={2}
                  fill="url(#expGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Payment Mode Mix */}
        <section className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-white">
              Payment Mode Split
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              All recorded collections & credit volume
            </p>
          </div>

          <div className="h-[200px] w-full my-2">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={paymentMix}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={3}
                  isAnimationActive={false}
                >
                  {paymentMix.map((entry) => (
                    <Cell
                      key={entry.mode}
                      fill={PIE_COLORS[entry.mode] ?? '#64748B'}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => formatINR(Number(value ?? 0))}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="space-y-2 text-xs">
            {paymentMix.map((item) => (
              <li
                key={item.mode}
                className="flex items-center justify-between text-stone-700 dark:text-slate-300"
              >
                <span className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: PIE_COLORS[item.mode] }}
                  />
                  {item.name} ({item.count})
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(item.value)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Net Cashflow Bar Chart */}
        <section className="lg:col-span-12 rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 sm:p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-stone-900 dark:text-white">
              Net Profit & Udhaar Recovery
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Net earnings alongside credit collections over the selected timeframe
            </p>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={tickColor}
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke={tickColor}
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => formatINR(Number(value ?? 0))}
                />
                <Bar
                  dataKey="net"
                  name="Net Profit"
                  fill="#1D4ED8"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="udhaarCollected"
                  name="Udhaar Collected"
                  fill="#D97706"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
