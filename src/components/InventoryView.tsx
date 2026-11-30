import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Minus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { InventoryItem } from '../types';
import {
  formatINR,
  formatRelativeTime,
  validatePositiveAmount,
} from '../lib/businessLogic';
import { AnimatedNumber, WordReveal } from './WordReveal';

interface InventoryViewProps {
  items: InventoryItem[];
  inventoryValuation: number;
  onAdjustStock: (id: string, delta: number) => void;
  onAddProduct: (item: {
    name: string;
    category: string;
    quantity: number;
    unit: string;
    price: number;
    lowStockThreshold: number;
  }) => void;
  onDeleteProduct: (id: string) => void;
}

export function InventoryView({
  items,
  inventoryValuation,
  onAdjustStock,
  onAddProduct,
  onDeleteProduct,
}: InventoryViewProps) {
  const [filter, setFilter] = useState<'all' | 'low'>('all');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Staples');
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState('packet');
  const [price, setPrice] = useState('');
  const [threshold, setThreshold] = useState('5');
  const [error, setError] = useState<string | null>(null);

  const lowCount = items.filter(
    (i) => i.quantity <= i.lowStockThreshold,
  ).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'low' && item.quantity > item.lowStockThreshold) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.category} ${item.unit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filter, search]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Product name is required.');
      return;
    }
    const validPrice = validatePositiveAmount(price);
    if (!validPrice) {
      setError('Enter a valid selling price greater than ₹0.');
      return;
    }
    const qty = Number(quantity);
    const thresh = Number(threshold);
    if (!Number.isFinite(qty) || qty < 0) {
      setError('Initial quantity must be 0 or higher.');
      return;
    }
    onAddProduct({
      name: name.trim(),
      category: category.trim() || 'General',
      quantity: Math.round(qty),
      unit: unit.trim() || 'unit',
      price: validPrice,
      lowStockThreshold: Number.isFinite(thresh) && thresh >= 0 ? thresh : 5,
    });
    setName('');
    setPrice('');
    setQuantity('10');
    setShowAdd(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <WordReveal
            as="h1"
            text="Inventory & Stock Control"
            className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white"
          />
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Monitor product stock, low-inventory alerts, and update counts by voice or tap
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Total Stock Value
          </span>
          <AnimatedNumber
            value={inventoryValuation}
            className="mt-1.5 block font-mono text-2xl font-bold text-stone-900 dark:text-white"
          />
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Low Stock Alerts
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
            {lowCount}{' '}
            <span className="text-sm font-sans font-normal text-stone-500">
              items need reorder
            </span>
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Voice Stock Command
          </span>
          <p className="mt-1.5 text-sm font-medium text-stone-800 dark:text-slate-200">
            “5 bag Aashirvaad Atta stock mein add karo”
          </p>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-stone-900 dark:text-white">
              Add New Inventory Product
            </h2>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              aria-label="Close add product form"
              className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Product Name
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Parle-G Biscuit Family Pack"
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
              >
                <option value="Staples">Staples</option>
                <option value="Grains & Flour">Grains & Flour</option>
                <option value="Cooking Oil">Cooking Oil</option>
                <option value="Dairy">Dairy</option>
                <option value="Beverages">Beverages</option>
                <option value="Snacks & Instant">Snacks & Instant</option>
                <option value="Personal Care">Personal Care</option>
              </select>
            </label>
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Unit Price (₹)
              <input
                type="number"
                min="1"
                step="any"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="85"
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm font-mono text-stone-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Current Stock
              <input
                type="number"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm font-mono text-stone-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Unit Label
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="packet / kg / bag"
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Low-Stock Alert Threshold
              <input
                type="number"
                min="0"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm font-mono text-stone-900 dark:text-white"
              />
            </label>
          </div>
          {error && (
            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              Save Product
            </button>
          </div>
        </form>
      )}

      {/* Inventory Table */}
      <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] overflow-hidden">
        <div className="p-4 border-b border-[#E6E2D8] dark:border-[#263241] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EA] dark:bg-[#1A2430]">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-stone-900 dark:text-white shadow-xs'
                  : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              All Products ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('low')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === 'low'
                  ? 'bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 shadow-xs'
                  : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              Low Stock ({lowCount})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items or category..."
              aria-label="Search inventory products"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-xs text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#ECE8DF] dark:border-[#222D3B] text-xs font-medium text-stone-500 dark:text-slate-400 bg-[#FAF9F5] dark:bg-[#0F172A]">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4 text-right">Unit Price</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Stock Control</th>
                <th className="py-3 px-4 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8DF] dark:divide-[#222D3B] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-sm text-stone-500 dark:text-slate-400"
                  >
                    No products match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isLow = item.quantity <= item.lowStockThreshold;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[#FAF9F5] dark:hover:bg-[#1A2430]/50 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-stone-900 dark:text-slate-100">
                          {item.name}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-slate-400">
                          {item.category} · Updated {formatRelativeTime(item.updatedAt)}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-stone-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatINR(item.price)}
                        <span className="text-xs font-sans text-stone-500 dark:text-slate-400">
                          /{item.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {isLow ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-red-600 dark:text-red-400">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            Low Stock (min {item.lowStockThreshold})
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            In Stock
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAdjustStock(item.id, -1)}
                            disabled={item.quantity <= 0}
                            aria-label={`Decrease stock for ${item.name}`}
                            className="w-7 h-7 rounded-lg border border-stone-300 dark:border-slate-700 flex items-center justify-center text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-[4.5rem] text-center font-mono text-sm font-semibold text-stone-900 dark:text-white tabular-nums">
                            {item.quantity} {item.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAdjustStock(item.id, 1)}
                            aria-label={`Increase stock for ${item.name}`}
                            className="w-7 h-7 rounded-lg border border-stone-300 dark:border-slate-700 flex items-center justify-center text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onAdjustStock(item.id, 5)}
                            aria-label={`Add 5 units to ${item.name}`}
                            className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                          >
                            +5
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(item.id)}
                          aria-label={`Delete product ${item.name}`}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
