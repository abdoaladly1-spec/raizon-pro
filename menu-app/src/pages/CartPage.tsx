import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { Cart } from '../components/Cart';
import { useMenu } from '../hooks/useMenu';
import { RestaurantSettings } from '../lib/types';

export function CartPage() {
  const { fetchRestaurantSettings } = useMenu();

  const [settings, setSettings] = useState<RestaurantSettings | null>(null);

  useEffect(() => {
    const loadSettings = async () => {
      const data = await fetchRestaurantSettings();
      setSettings(data);
    };
    loadSettings();
  }, []);

  return (
    <Layout>
      <div className="max-w-2xl mx-auto">
        <Cart settings={settings} />
      </div>
    </Layout>
  );
}