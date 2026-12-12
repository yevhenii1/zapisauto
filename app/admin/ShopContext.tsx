'use client';
import { createContext, useContext } from 'react';
import type { Shop } from '@/lib/types';

// Дані майстерні власника доступні в усіх розділах панелі через useShop()
const ShopContext = createContext<Shop | null>(null);

export const ShopProvider = ShopContext.Provider;

export function useShop(): Shop {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error('useShop must be used inside the admin panel');
  return shop;
}