import type { ShopState } from '../types';
import { createInitialSeedState } from './seedData';

const STORAGE_KEY = 'dukaanvoice_ai_state_v1';

export function loadShopState(): ShopState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createInitialSeedState();
      saveShopState(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<ShopState>;
    const seed = createInitialSeedState();
    return {
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : seed.transactions,
      customers: Array.isArray(parsed.customers)
        ? parsed.customers
        : seed.customers,
      inventory: Array.isArray(parsed.inventory)
        ? parsed.inventory
        : seed.inventory,
      activities: Array.isArray(parsed.activities)
        ? parsed.activities
        : seed.activities,
      settings: {
        ...seed.settings,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return createInitialSeedState();
  }
}

export function saveShopState(state: ShopState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function resetShopState(): ShopState {
  const fresh = createInitialSeedState();
  fresh.settings.onboardingCompleted = true;
  saveShopState(fresh);
  return fresh;
}
