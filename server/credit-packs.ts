/**
 * Server-side credit pack catalog for secure webhook validation
 * This is the single source of truth for all credit pack pricing and amounts
 */

export interface CreditPack {
  id: string;
  name: string;
  amount: number;      // Number of credits
  price: number;       // Price in cents (regular price)
  autoReloadPrice: number;  // Price in cents with 10% discount
  description?: string;
}

/**
 * Official credit pack catalog - server-side source of truth
 * All webhook validations must use this catalog to prevent pricing manipulation
 */
export const CREDIT_PACKS: Record<string, CreditPack> = {
  micro: {
    id: 'micro',
    name: 'Micro Pack',
    amount: 30,
    price: 499,        // $4.99
    autoReloadPrice: 449,  // $4.49 (10% off)
    description: '30 scans for light usage'
  },
  growth: {
    id: 'growth', 
    name: 'Growth Pack',
    amount: 250,
    price: 1799,       // $17.99
    autoReloadPrice: 1619, // $16.19 (10% off)
    description: '250 scans for growing businesses'
  },
  power: {
    id: 'power',
    name: 'Power Pack', 
    amount: 1000,
    price: 5999,       // $59.99
    autoReloadPrice: 5399, // $53.99 (10% off)
    description: '1000 scans for high-volume users'
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise Pack',
    amount: 3250, 
    price: 12999,      // $129.99
    autoReloadPrice: 11699, // $116.99 (10% off)
    description: '3250 scans for enterprise teams'
  }
};

/**
 * Get a credit pack by ID with validation
 */
export function getCreditPack(packId: string): CreditPack | null {
  return CREDIT_PACKS[packId] || null;
}

/**
 * Validate pack pricing against the official catalog
 */
export function validatePackPricing(packId: string, expectedPrice: number, isAutoReload: boolean): boolean {
  const pack = getCreditPack(packId);
  if (!pack) {
    console.error(`Invalid pack ID: ${packId}`);
    return false;
  }
  
  const correctPrice = isAutoReload ? pack.autoReloadPrice : pack.price;
  
  if (expectedPrice !== correctPrice) {
    console.error(`Price mismatch for pack ${packId}: expected ${correctPrice}, got ${expectedPrice}`);
    return false;
  }
  
  return true;
}

/**
 * Get all available credit packs (for frontend use)
 */
export function getAllCreditPacks(): CreditPack[] {
  return Object.values(CREDIT_PACKS);
}

/**
 * Calculate the correct price for a pack (with auto-reload discount if applicable)
 */
export function calculatePackPrice(packId: string, isAutoReload: boolean): number | null {
  const pack = getCreditPack(packId);
  if (!pack) return null;
  
  return isAutoReload ? pack.autoReloadPrice : pack.price;
}