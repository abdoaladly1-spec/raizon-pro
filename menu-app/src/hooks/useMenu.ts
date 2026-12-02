import { useState, useEffect, useCallback } from 'react';
import { MenuCategory, MenuItem } from '../lib/types';
import { fetchCategories, fetchMenuItems, fetchPopularItems, fetchRestaurantSettings, subscribeToMenuChanges } from '../lib/supabase';

export function useMenu() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [popularItems, setPopularItems] = useState<MenuItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    try {
      const data = await fetchCategories();
      setCategories(data);
      if (data.length > 0 && !selectedCategory) {
        setSelectedCategory(data[0].id);
      }
    } catch (err) {
      console.error('Error loading categories:', err);
      setError('فشل تحميل الأقسام');
    }
  }, [selectedCategory]);

  const loadItems = useCallback(async (categoryId?: string) => {
    try {
      const data = await fetchMenuItems(categoryId);
      setItems(data);
    } catch (err) {
      console.error('Error loading items:', err);
      setError('فشل تحميل الأصناف');
    }
  }, []);

  const loadPopularItems = useCallback(async () => {
    try {
      const data = await fetchPopularItems();
      setPopularItems(data);
    } catch (err) {
      console.error('Error loading popular items:', err);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      await loadCategories();
      await loadPopularItems();
      setIsLoading(false);
    };
    init();
  }, [loadCategories, loadPopularItems]);

  useEffect(() => {
    if (selectedCategory) {
      loadItems(selectedCategory);
    }
  }, [selectedCategory, loadItems]);

  // Real-time subscriptions
  useEffect(() => {
    const unsubscribe = subscribeToMenuChanges(
      () => loadCategories(),
      () => {
        if (selectedCategory) loadItems(selectedCategory);
        loadPopularItems();
      }
    );

    return unsubscribe;
  }, [selectedCategory, loadCategories, loadItems, loadPopularItems]);

  const getItemsByCategory = useCallback((categoryId: string) => {
    return items.filter(item => item.category_id === categoryId);
  }, [items]);

  return {
    categories,
    items,
    popularItems,
    isLoading,
    error,
    selectedCategory,
    setSelectedCategory,
    loadCategories,
    loadItems,
    loadPopularItems,
    fetchRestaurantSettings,
    getItemsByCategory,
    refetch: () => {
      loadCategories();
      if (selectedCategory) loadItems(selectedCategory);
      loadPopularItems();
    },
  };
}