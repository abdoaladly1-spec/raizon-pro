import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { CheckoutForm } from '../components/CheckoutForm';
import { useMenu } from '../hooks/useMenu';
import { useCart } from '../hooks/useCart';
import { RestaurantSettings } from '../lib/types';

export function CheckoutPage() {
  const { fetchRestaurantSettings } = useMenu();
  const { cartCount } = useCart();

  const [settings, setSettings] = useState<RestaurantSettings | null>(null);

  useEffect(() => {
    const loadSettings = async () => {
      const data = await fetchRestaurantSettings();
      setSettings(data);
    };
    loadSettings();
  }, []);

  // Redirect to cart if empty
  useEffect(() => {
    if (cartCount === 0) {
      window.location.href = '/cart';
    }
  }, [cartCount]);

  return (
    <Layout>
      <div className="max-w-2xl mx-auto">
        <CheckoutForm settings={settings} />
      </div>
    </Layout>
  );
}