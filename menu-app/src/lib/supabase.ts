import { createClient } from '@supabase/supabase-js';
import type { MenuCategory, MenuItem, RestaurantSettings } from './types';

// Use the same Supabase credentials from Flare One
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://cifijxcmmnosocnfizra.supabase.co';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable__oo-1NLPKUNyzQvv9-w2DQ_HeHWnqRl';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Menu Categories
export async function fetchCategories(): Promise<MenuCategory[]> {
  const { data, error } = await supabase
    .from('menu_categories')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true });

  if (error) {
    console.error('Error fetching categories:', error);
    return [];
  }

  return data || [];
}

export async function fetchCategoryById(id: string): Promise<MenuCategory | null> {
  const { data, error } = await supabase
    .from('menu_categories')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching category:', error);
    return null;
  }

  return data;
}

// Menu Items
export async function fetchMenuItems(categoryId?: string): Promise<MenuItem[]> {
  let query = supabase
    .from('menu_items')
    .select(`
      *,
      category:menu_categories(*)
    `)
    .eq('is_available', true)
    .order('display_order', { ascending: true });

  if (categoryId) {
    query = query.eq('category_id', categoryId);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching menu items:', error);
    return [];
  }

  return data || [];
}

export async function fetchPopularItems(limit: number = 10): Promise<MenuItem[]> {
  const { data, error } = await supabase
    .from('menu_items')
    .select(`
      *,
      category:menu_categories(*)
    `)
    .eq('is_available', true)
    .eq('is_popular', true)
    .order('display_order', { ascending: true })
    .limit(limit);

  if (error) {
    console.error('Error fetching popular items:', error);
    return [];
  }

  return data || [];
}

export async function fetchMenuItemById(id: string): Promise<MenuItem | null> {
  const { data, error } = await supabase
    .from('menu_items')
    .select(`
      *,
      category:menu_categories(*)
    `)
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching menu item:', error);
    return null;
  }

  return data;
}

// Restaurant Settings
export async function fetchRestaurantSettings(): Promise<RestaurantSettings | null> {
  const { data, error } = await supabase
    .from('restaurant_settings')
    .select('*')
    .single();

  if (error) {
    console.error('Error fetching restaurant settings:', error);
    return null;
  }

  return data;
}

// Real-time subscriptions
export function subscribeToMenuChanges(
  onCategoryChange: (payload: any) => void,
  onItemChange: (payload: any) => void
) {
  const categoryChannel = supabase
    .channel('menu_categories_changes')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'menu_categories' },
      onCategoryChange
    )
    .subscribe();

  const itemChannel = supabase
    .channel('menu_items_changes')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'menu_items' },
      onItemChange
    )
    .subscribe();

  return () => {
    supabase.removeChannel(categoryChannel);
    supabase.removeChannel(itemChannel);
  };
}