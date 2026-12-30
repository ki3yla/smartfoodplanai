export type BusinessType = 'gerai' | 'home-based' | 'katering';
export type MenuCategory = 'nasi' | 'lauk' | 'kuih' | 'minuman' | 'katering' | 'lain';
export type InventoryCategory = 'basah' | 'kering' | 'rempah' | 'bungkusan';
export type UnitType = 'kg' | 'g' | 'liter' | 'ml' | 'biji' | 'pek' | 'ikat' | 'botol' | 'ekor';

export interface UserProfile {
  ownerId: string;
  email: string;
  displayName: string;
  shopName: string;
  businessType: BusinessType;
  locationCity: string;
  phone?: string;
  targetMarginPct: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecipeIngredient {
  inventoryItemId?: string;
  name: string;
  qty: number;
  unit: UnitType;
  unitPrice: number;
}

export interface MenuItem {
  id: string;
  ownerId: string;
  name: string;
  category: MenuCategory;
  sellingPrice: number;
  yieldServings: number;
  costPerServing: number;
  ingredients: RecipeIngredient[];
  imageUrl?: string;
  aiTip?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  ownerId: string;
  name: string;
  category: InventoryCategory;
  unit: UnitType;
  stockQty: number;
  reorderLevel: number;
  unitPrice: number;
  expiryDate?: string;
  supplierName?: string;
  supplierPhone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyLog {
  id: string;
  ownerId: string;
  date: string;
  menuId: string;
  menuName: string;
  cookedQty: number;
  soldQty: number;
  wasteQty: number;
  unitCost: number;
  unitPrice: number;
  revenue: number;
  totalCost: number;
  profit: number;
  weatherNote?: string;
  calendarTag?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ForecastRecommendation {
  menuId: string;
  menuName: string;
  recommendedQty: number;
  baselineQty: number;
  wasteRisk: 'rendah' | 'sederhana' | 'tinggi';
  reason: string;
}

export interface AiForecast {
  id: string;
  ownerId: string;
  date: string;
  locationCity: string;
  weatherSummary: string;
  calendarContext: string;
  recommendations: ForecastRecommendation[];
  summaryNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  whatsappDraft?: string;
  createdAt?: unknown;
}

export interface WeatherInfo {
  location: string;
  date: string;
  tempNow: number;
  maxTemp: number;
  minTemp: number;
  rainProbability: number;
  condition: string;
  isRainy: boolean;
  summary: string;
  calendarTags: string[];
}

export interface StockShortage {
  itemId: string;
  itemName: string;
  unit: UnitType;
  required: number;
  available: number;
  shortfall: number;
}

export interface StockUnitMismatch {
  ingredientName: string;
  recipeUnit: UnitType;
  stockUnit: UnitType;
}

export interface ProductionLogResult {
  deductedCount: number;
  shortages: StockShortage[];
  unitMismatches: StockUnitMismatch[];
}

export type AppTab =
  | 'ringkasan'
  | 'perancang'
  | 'menu'
  | 'stok'
  | 'pembantu'
  | 'profil';
