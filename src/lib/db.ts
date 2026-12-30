import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { convertUnitQty, MENU_IMAGES, offsetDateISO, sanitizeId, todayISO } from './malaysia';
import type {
  AiForecast,
  ChatMessage,
  DailyLog,
  InventoryItem,
  MenuItem,
  ProductionLogResult,
  RecipeIngredient,
  StockShortage,
  StockUnitMismatch,
  UserProfile,
} from '../types';

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  input: Omit<UserProfile, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload = {
      ownerId: uid,
      email: input.email.trim().slice(0, 160),
      displayName: input.displayName.trim().slice(0, 100) || 'Peniaga',
      shopName: input.shopName.trim().slice(0, 100) || 'Dapur Saya',
      businessType: input.businessType,
      locationCity: input.locationCity.trim().slice(0, 80) || 'Shah Alam',
      phone: (input.phone || '').trim().slice(0, 30),
      targetMarginPct: Math.min(95, Math.max(0, Number(input.targetMarginPct) || 40)),
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    };
    if (isNew) {
      await setDoc(doc(db, 'users', uid), payload);
    } else {
      await updateDoc(doc(db, 'users', uid), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function listMenus(uid: string): Promise<MenuItem[]> {
  try {
    const q = query(
      collection(db, 'menus'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'menus');
  }
}

export async function saveMenuItem(
  uid: string,
  menu: Omit<MenuItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || sanitizeId('menu');
  const path = `menus/${id}`;
  try {
    const cleanIngredients = menu.ingredients.slice(0, 25).map((ing) => ({
      ...(ing.inventoryItemId ? { inventoryItemId: ing.inventoryItemId } : {}),
      name: ing.name.trim().slice(0, 100),
      qty: Math.max(0, Number(ing.qty) || 0),
      unit: ing.unit,
      unitPrice: Math.max(0, Number(ing.unitPrice) || 0),
    }));
    const payload = {
      ownerId: uid,
      name: menu.name.trim().slice(0, 100),
      category: menu.category,
      sellingPrice: Math.max(0, Math.min(100000, Number(menu.sellingPrice) || 0)),
      yieldServings: Math.max(1, Math.min(10000, Number(menu.yieldServings) || 1)),
      costPerServing: Math.max(0, Math.min(100000, Number(menu.costPerServing.toFixed(2)) || 0)),
      ingredients: cleanIngredients,
      imageUrl: (menu.imageUrl || '').trim().slice(0, 260),
      aiTip: (menu.aiTip || '').trim().slice(0, 800),
      updatedAt: serverTimestamp(),
      ...(existingId ? {} : { createdAt: serverTimestamp() }),
    };
    if (existingId) {
      await updateDoc(doc(db, 'menus', id), payload);
    } else {
      await setDoc(doc(db, 'menus', id), payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMenuItem(id: string): Promise<void> {
  const path = `menus/${id}`;
  try {
    await deleteDoc(doc(db, 'menus', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listInventory(uid: string): Promise<InventoryItem[]> {
  try {
    const q = query(
      collection(db, 'inventory'),
      where('ownerId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inventory');
  }
}

export async function saveInventoryItem(
  uid: string,
  item: Omit<InventoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || sanitizeId('inv');
  const path = `inventory/${id}`;
  try {
    const payload = {
      ownerId: uid,
      name: item.name.trim().slice(0, 100),
      category: item.category,
      unit: item.unit,
      stockQty: Math.max(0, Math.min(1000000, Number(item.stockQty) || 0)),
      reorderLevel: Math.max(0, Math.min(1000000, Number(item.reorderLevel) || 0)),
      unitPrice: Math.max(0, Math.min(100000, Number(item.unitPrice) || 0)),
      expiryDate: (item.expiryDate || '').trim().slice(0, 10),
      supplierName: (item.supplierName || '').trim().slice(0, 100),
      supplierPhone: (item.supplierPhone || '').trim().slice(0, 30),
      updatedAt: serverTimestamp(),
      ...(existingId ? {} : { createdAt: serverTimestamp() }),
    };
    if (existingId) {
      await updateDoc(doc(db, 'inventory', id), payload);
    } else {
      await setDoc(doc(db, 'inventory', id), payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteInventoryItem(id: string): Promise<void> {
  const path = `inventory/${id}`;
  try {
    await deleteDoc(doc(db, 'inventory', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listDailyLogs(uid: string): Promise<DailyLog[]> {
  try {
    const q = query(
      collection(db, 'dailyLogs'),
      where('ownerId', '==', uid),
      limit(90),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<DailyLog, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'dailyLogs');
  }
}

function resolveInventoryMatch(
  ing: RecipeIngredient,
  inventory: InventoryItem[],
): InventoryItem | undefined {
  if (ing.inventoryItemId) {
    return inventory.find((it) => it.id === ing.inventoryItemId);
  }
  const normalizedName = ing.name.trim().toLowerCase();
  if (!normalizedName) return undefined;
  const matches = inventory.filter((it) => it.name.trim().toLowerCase() === normalizedName);
  return matches.length === 1 ? matches[0] : undefined;
}

export async function recordDailyProductionLog(
  uid: string,
  menu: MenuItem,
  inventory: InventoryItem[],
  params: {
    date: string;
    cookedQty: number;
    soldQty: number;
    wasteQty: number;
    weatherNote?: string;
    calendarTag?: string;
    deductStock: boolean;
  },
): Promise<ProductionLogResult> {
  const logId = sanitizeId('log');
  const cookedQty = Math.max(0, Math.round(params.cookedQty));
  const soldQty = Math.max(0, Math.min(cookedQty, Math.round(params.soldQty)));
  const wasteQty = Math.max(0, Math.min(cookedQty - soldQty, Math.round(params.wasteQty)));
  const revenue = Number((soldQty * menu.sellingPrice).toFixed(2));
  const totalCost = Number((cookedQty * menu.costPerServing).toFixed(2));
  const profit = Number((revenue - totalCost).toFixed(2));

  try {
    const shouldDeduct = params.deductStock && menu.yieldServings > 0 && cookedQty > 0;
    const matchedIngs = shouldDeduct
      ? menu.ingredients
          .map((ing) => ({ ing, inv: resolveInventoryMatch(ing, inventory) }))
          .filter((entry): entry is { ing: RecipeIngredient; inv: InventoryItem } => Boolean(entry.inv))
      : [];
    const uniqueInvIds = Array.from(new Set(matchedIngs.map((entry) => entry.inv.id)));

    return await runTransaction(db, async (tx) => {
      // Read all unique inventory documents before issuing any writes.
      const freshItems = new Map<string, InventoryItem>();
      for (const invId of uniqueInvIds) {
        const snap = await tx.get(doc(db, 'inventory', invId));
        if (snap.exists()) {
          freshItems.set(invId, { id: snap.id, ...(snap.data() as Omit<InventoryItem, 'id'>) });
        }
      }

      const shortages: StockShortage[] = [];
      const unitMismatches: StockUnitMismatch[] = [];
      const requiredMap = new Map<string, { item: InventoryItem; required: number }>();

      if (shouldDeduct) {
        const ratio = cookedQty / menu.yieldServings;
        for (const { ing, inv } of matchedIngs) {
          const freshInv = freshItems.get(inv.id);
          if (!freshInv) continue;
          const rawRequired = Math.max(0, (Number(ing.qty) || 0) * ratio);
          if (rawRequired <= 0) continue;

          const converted = convertUnitQty(rawRequired, ing.unit, freshInv.unit);
          if (converted === null) {
            unitMismatches.push({
              ingredientName: ing.name,
              recipeUnit: ing.unit,
              stockUnit: freshInv.unit,
            });
            continue;
          }

          const existing = requiredMap.get(freshInv.id);
          const nextRequired = Number(((existing?.required || 0) + converted).toPrecision(12));
          requiredMap.set(freshInv.id, { item: freshInv, required: nextRequired });
        }
      }

      tx.set(doc(db, 'dailyLogs', logId), {
        ownerId: uid,
        date: params.date,
        menuId: menu.id,
        menuName: menu.name.slice(0, 100),
        cookedQty,
        soldQty,
        wasteQty,
        unitCost: Number(menu.costPerServing.toFixed(2)),
        unitPrice: Number(menu.sellingPrice.toFixed(2)),
        revenue,
        totalCost,
        profit,
        weatherNote: (params.weatherNote || '').slice(0, 120),
        calendarTag: (params.calendarTag || '').slice(0, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      let deductedCount = 0;
      for (const [invId, { item, required }] of requiredMap.entries()) {
        if (required <= 0) continue;
        const available = Math.max(0, Number(item.stockQty) || 0);
        let nextQty: number;
        if (required > available + 1e-9) {
          shortages.push({
            itemId: invId,
            itemName: item.name,
            unit: item.unit,
            required: Number(required.toFixed(3)),
            available: Number(available.toFixed(3)),
            shortfall: Number((required - available).toFixed(3)),
          });
          nextQty = 0;
        } else {
          nextQty = Math.max(0, Number((available - required).toFixed(3)));
        }

        tx.update(doc(db, 'inventory', invId), {
          stockQty: nextQty,
          updatedAt: serverTimestamp(),
        });
        deductedCount += 1;
      }

      return { deductedCount, shortages, unitMismatches };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dailyLogs/${logId}`);
  }
}

export async function deleteDailyLog(id: string): Promise<void> {
  const path = `dailyLogs/${id}`;
  try {
    await deleteDoc(doc(db, 'dailyLogs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listForecasts(uid: string): Promise<AiForecast[]> {
  try {
    const q = query(
      collection(db, 'aiForecasts'),
      where('ownerId', '==', uid),
      limit(15),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AiForecast, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'aiForecasts');
  }
}

export async function saveForecast(
  uid: string,
  forecast: Omit<AiForecast, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = sanitizeId('fc');
  const path = `aiForecasts/${id}`;
  try {
    await setDoc(doc(db, 'aiForecasts', id), {
      ownerId: uid,
      date: forecast.date,
      locationCity: forecast.locationCity.slice(0, 80),
      weatherSummary: forecast.weatherSummary.slice(0, 200),
      calendarContext: forecast.calendarContext.slice(0, 200),
      recommendations: forecast.recommendations.slice(0, 15),
      summaryNote: forecast.summaryNote.slice(0, 1200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listChatMessages(uid: string): Promise<ChatMessage[]> {
  try {
    const q = query(
      collection(db, 'chatMessages'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return ta - tb;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'chatMessages');
  }
}

export async function addChatMessage(
  uid: string,
  role: 'user' | 'assistant',
  content: string,
  whatsappDraft?: string,
): Promise<string> {
  const id = sanitizeId('msg');
  const path = `chatMessages/${id}`;
  try {
    await setDoc(doc(db, 'chatMessages', id), {
      ownerId: uid,
      role,
      content: content.slice(0, 4000),
      whatsappDraft: (whatsappDraft || '').slice(0, 2000),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearChatMessages(messages: ChatMessage[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const msg of messages) {
      batch.delete(doc(db, 'chatMessages', msg.id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'chatMessages');
  }
}

export async function seedMalaysianSampleData(uid: string): Promise<void> {
  const batch1 = writeBatch(db);
  const invBerasId = sanitizeId('inv_beras');
  const invSantanId = sanitizeId('inv_santan');
  const invAyamId = sanitizeId('inv_ayam');
  const invTelurId = sanitizeId('inv_telur');
  const invCiliId = sanitizeId('inv_cili');
  const invBilisId = sanitizeId('inv_bilis');
  const invTepungId = sanitizeId('inv_tepung');
  const invKentangId = sanitizeId('inv_kentang');

  const sampleInventory: Array<{ id: string; data: Omit<InventoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> }> = [
    {
      id: invBerasId,
      data: {
        name: 'Beras Wangi',
        category: 'kering',
        unit: 'kg',
        stockQty: 18,
        reorderLevel: 10,
        unitPrice: 4.5,
        expiryDate: offsetDateISO(-180),
        supplierName: 'Borong Beras Al-Barakah',
        supplierPhone: '012-3456789',
      },
    },
    {
      id: invSantanId,
      data: {
        name: 'Santan Kotak Segar',
        category: 'basah',
        unit: 'liter',
        stockQty: 3.5,
        reorderLevel: 5,
        unitPrice: 12.5,
        expiryDate: offsetDateISO(-5),
        supplierName: 'Kedai Runcit Borong Amin',
        supplierPhone: '013-8877665',
      },
    },
    {
      id: invAyamId,
      data: {
        name: 'Ayam Segar Halal',
        category: 'basah',
        unit: 'ekor',
        stockQty: 4,
        reorderLevel: 6,
        unitPrice: 16.5,
        expiryDate: offsetDateISO(-2),
        supplierName: 'Pembekal Ayam Segar Maju',
        supplierPhone: '019-2233445',
      },
    },
    {
      id: invTelurId,
      data: {
        name: 'Telur Gred B',
        category: 'basah',
        unit: 'biji',
        stockQty: 45,
        reorderLevel: 60,
        unitPrice: 0.45,
        expiryDate: offsetDateISO(-12),
        supplierName: 'Ladang Telur Sejahtera',
        supplierPhone: '017-6655443',
      },
    },
    {
      id: invCiliId,
      data: {
        name: 'Cili Kering',
        category: 'rempah',
        unit: 'kg',
        stockQty: 1.8,
        reorderLevel: 2,
        unitPrice: 18,
        expiryDate: offsetDateISO(-90),
        supplierName: 'Kedai Rempah Pasar Borong',
        supplierPhone: '011-9988776',
      },
    },
    {
      id: invBilisId,
      data: {
        name: 'Ikan Bilis Kopek',
        category: 'kering',
        unit: 'kg',
        stockQty: 2.2,
        reorderLevel: 1.5,
        unitPrice: 36,
        expiryDate: offsetDateISO(-60),
        supplierName: 'Borong Hasil Laut Tanjung',
        supplierPhone: '014-3322110',
      },
    },
    {
      id: invTepungId,
      data: {
        name: 'Tepung Gandum',
        category: 'kering',
        unit: 'kg',
        stockQty: 2,
        reorderLevel: 5,
        unitPrice: 3.1,
        expiryDate: offsetDateISO(-150),
        supplierName: 'Kedai Runcit Borong Amin',
        supplierPhone: '013-8877665',
      },
    },
    {
      id: invKentangId,
      data: {
        name: 'Ubi Kentang',
        category: 'basah',
        unit: 'kg',
        stockQty: 6,
        reorderLevel: 4,
        unitPrice: 4.8,
        expiryDate: offsetDateISO(-14),
        supplierName: 'Pasar Borong Selangor',
        supplierPhone: '012-7766554',
      },
    },
  ];

  for (const row of sampleInventory) {
    batch1.set(doc(db, 'inventory', row.id), {
      ownerId: uid,
      ...row.data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const menuNasiLemakId = sanitizeId('menu_nasilemak');
  const menuNasiAyamId = sanitizeId('menu_nasiayam');
  const menuKaripapId = sanitizeId('menu_karipap');

  const nasiLemakIngs = [
    { inventoryItemId: invBerasId, name: 'Beras Wangi', qty: 3, unit: 'kg', unitPrice: 4.5 },
    { inventoryItemId: invSantanId, name: 'Santan Kotak Segar', qty: 1.5, unit: 'liter', unitPrice: 12.5 },
    { inventoryItemId: invTelurId, name: 'Telur Gred B', qty: 20, unit: 'biji', unitPrice: 0.45 },
    { inventoryItemId: invCiliId, name: 'Cili Kering', qty: 0.4, unit: 'kg', unitPrice: 18 },
    { inventoryItemId: invBilisId, name: 'Ikan Bilis Kopek', qty: 0.5, unit: 'kg', unitPrice: 36 },
  ];
  const nlCost = Number(
    (nasiLemakIngs.reduce((s, i) => s + i.qty * i.unitPrice, 0) / 40).toFixed(2),
  );

  const nasiAyamIngs = [
    { inventoryItemId: invBerasId, name: 'Beras Wangi', qty: 3.5, unit: 'kg', unitPrice: 4.5 },
    { inventoryItemId: invAyamId, name: 'Ayam Segar Halal', qty: 4, unit: 'ekor', unitPrice: 16.5 },
    { inventoryItemId: invCiliId, name: 'Cili Kering', qty: 0.25, unit: 'kg', unitPrice: 18 },
  ];
  const naCost = Number(
    (nasiAyamIngs.reduce((s, i) => s + i.qty * i.unitPrice, 0) / 28).toFixed(2),
  );

  const karipapIngs = [
    { inventoryItemId: invTepungId, name: 'Tepung Gandum', qty: 2, unit: 'kg', unitPrice: 3.1 },
    { inventoryItemId: invKentangId, name: 'Ubi Kentang', qty: 3, unit: 'kg', unitPrice: 4.8 },
  ];
  const kpCost = Number(
    (karipapIngs.reduce((s, i) => s + i.qty * i.unitPrice, 0) / 60).toFixed(2),
  );

  const menusData = [
    {
      id: menuNasiLemakId,
      name: 'Nasi Lemak Bungkus Biasa',
      category: 'nasi',
      sellingPrice: 4.0,
      yieldServings: 40,
      costPerServing: nlCost,
      ingredients: nasiLemakIngs,
      imageUrl: MENU_IMAGES.nasiLemak,
      aiTip: 'Beli ikan bilis & cili kering pek borong 2kg untuk jimat sekitar RM0.18 sebungkus.',
    },
    {
      id: menuNasiAyamId,
      name: 'Nasi Ayam Hainan',
      category: 'nasi',
      sellingPrice: 7.5,
      yieldServings: 28,
      costPerServing: naCost,
      ingredients: nasiAyamIngs,
      imageUrl: MENU_IMAGES.nasiAyam,
      aiTip: 'Harga ayam tinggi minggu ini. Pantau potongan berat supaya kekal 1 ekor = 7 hidangan.',
    },
    {
      id: menuKaripapId,
      name: 'Karipap Pusing Kentang',
      category: 'kuih',
      sellingPrice: 1.0,
      yieldServings: 60,
      costPerServing: kpCost,
      ingredients: karipapIngs,
      imageUrl: MENU_IMAGES.karipap,
      aiTip: 'Margin sangat sihat! Boleh buat pek promosi 5 biji RM4.50 waktu pagi hujung minggu.',
    },
  ];

  for (const m of menusData) {
    batch1.set(doc(db, 'menus', m.id), {
      ownerId: uid,
      name: m.name,
      category: m.category,
      sellingPrice: m.sellingPrice,
      yieldServings: m.yieldServings,
      costPerServing: m.costPerServing,
      ingredients: m.ingredients,
      imageUrl: m.imageUrl,
      aiTip: m.aiTip,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch1.commit();

    const batch2 = writeBatch(db);
    const logRows = [
      { daysAgo: 6, menu: menusData[0], cooked: 80, sold: 76, waste: 4, wx: 'Cerah' },
      { daysAgo: 5, menu: menusData[0], cooked: 85, sold: 82, waste: 3, wx: 'Cerah berawan' },
      { daysAgo: 4, menu: menusData[0], cooked: 75, sold: 58, waste: 17, wx: 'Hujan lebat' },
      { daysAgo: 3, menu: menusData[0], cooked: 70, sold: 68, waste: 2, wx: 'Mendung' },
      { daysAgo: 2, menu: menusData[0], cooked: 90, sold: 88, waste: 2, wx: 'Cerah' },
      { daysAgo: 1, menu: menusData[0], cooked: 85, sold: 80, waste: 5, wx: 'Hujan petang' },
      { daysAgo: 3, menu: menusData[1], cooked: 45, sold: 42, waste: 3, wx: 'Mendung' },
      { daysAgo: 2, menu: menusData[1], cooked: 50, sold: 49, waste: 1, wx: 'Cerah' },
      { daysAgo: 1, menu: menusData[1], cooked: 45, sold: 37, waste: 8, wx: 'Hujan petang' },
      { daysAgo: 1, menu: menusData[2], cooked: 120, sold: 112, waste: 8, wx: 'Hujan petang' },
    ];

    for (const r of logRows) {
      const revenue = Number((r.sold * r.menu.sellingPrice).toFixed(2));
      const totalCost = Number((r.cooked * r.menu.costPerServing).toFixed(2));
      const profit = Number((revenue - totalCost).toFixed(2));
      batch2.set(doc(db, 'dailyLogs', sanitizeId('log')), {
        ownerId: uid,
        date: r.daysAgo === 0 ? todayISO() : offsetDateISO(r.daysAgo),
        menuId: r.menu.id,
        menuName: r.menu.name,
        cookedQty: r.cooked,
        soldQty: r.sold,
        wasteQty: r.waste,
        unitCost: r.menu.costPerServing,
        unitPrice: r.menu.sellingPrice,
        revenue,
        totalCost,
        profit,
        weatherNote: r.wx,
        calendarTag: r.daysAgo <= 2 ? 'Hujung Minggu' : 'Hari Bekerja',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedMalaysianSampleData');
  }
}
