import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatPrice, calculateOrderTotal } from '../lib/utils';
import { Plus, Minus, Trash2, ArrowLeft, ShoppingBag, Truck, Utensils } from 'lucide-react';
import { useCart } from '../hooks/useCart';
import { RestaurantSettings } from '../lib/types';

interface CartProps {
  settings?: RestaurantSettings | null;
  onClose?: () => void;
}

export function Cart({ settings, onClose }: CartProps) {
  const { t } = useTranslation();
  const { cart, updateQuantity, removeItem, clearCart, cartCount, isLoaded } = useCart();

  if (!isLoaded) {
    return (
      <div className="animate-pulse space-y-4">
        {[1, 2, 3].map(i => (
          <div key={i} className="h-24 bg-tertiary rounded-2xl" />
        ))}
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
        <div className="w-24 h-24 rounded-2xl bg-tertiary flex items-center justify-center mb-6">
          <ShoppingBag className="w-10 h-10 text-tertiary" />
        </div>
        <h2 className="font-arabic text-2xl font-bold text-primary mb-2">{t('cart_empty')}</h2>
        <p className="text-secondary mb-8">{t('cart_empty_subtitle')}</p>
        <Link
          to="/menu"
          className="inline-flex items-center gap-2 px-6 py-3 bg-primary-500 text-white rounded-xl font-medium hover:bg-primary-600 transition-colors"
        >
          <Utensils className="w-5 h-5" />
          <span>{t('continue_shopping')}</span>
        </Link>
        {onClose && (
          <button
            onClick={onClose}
            className="mt-4 text-secondary hover:text-primary text-sm"
          >
            <ArrowLeft className="w-4 h-4 inline-block ml-1" />
            {t('menu')}
          </button>
        )}
      </div>
    );
  }

  const taxRate = settings?.tax_rate || 0.14;
  const deliveryFee = settings?.delivery_fee || 0;
  const freeDeliveryThreshold = settings?.min_order_for_free_delivery || 0;
  const currencySymbol = settings?.currency_symbol || 'ج.م';

  const { subtotal, tax, delivery, total } = calculateOrderTotal(
    cart.map(c => ({ price: c.item.price, quantity: c.quantity })),
    taxRate,
    deliveryFee,
    freeDeliveryThreshold
  );

  const isFreeDelivery = subtotal >= freeDeliveryThreshold && freeDeliveryThreshold > 0;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-arabic text-2xl font-bold text-primary flex items-center gap-2">
          <ShoppingBag className="w-6 h-6 text-primary-500" />
          {t('cart_title')} <span className="text-primary-500">({cartCount})</span>
        </h1>
        {onClose && (
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-secondary hover:text-primary hover:bg-tertiary transition-colors"
            aria-label={t('menu')}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Cart Items */}
      <div className="flex-1 overflow-y-auto space-y-3 mb-6 pr-2">
        {cart.map((cartItem, index) => (
          <CartItemCard
            key={`${cartItem.item.id}-${index}`}
            cartItem={cartItem}
            currencySymbol={currencySymbol}
            onUpdateQuantity={updateQuantity}
            onRemove={removeItem}
          />
        ))}
      </div>

      {/* Order Summary */}
      <div className="bg-card rounded-2xl border border-primary p-5 sticky bottom-0 shadow-lg">
        <div className="space-y-3 mb-4">
          <div className="flex justify-between text-secondary">
            <span>{t('subtotal')}</span>
            <span className="font-medium">{formatPrice(subtotal, currencySymbol)}</span>
          </div>
          <div className="flex justify-between text-secondary">
            <span>{t('tax')} ({(taxRate * 100).toFixed(0)}%)</span>
            <span className="font-medium">{formatPrice(tax, currencySymbol)}</span>
          </div>
          <div className="flex justify-between text-secondary">
            <span className="flex items-center gap-1">
              {t('delivery_fee')}
              {isFreeDelivery && (
                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium dark:bg-green-900/30 dark:text-green-300">
                  {t('free_delivery')}
                </span>
              )}
            </span>
            <span className="font-medium">
              {isFreeDelivery ? t('free_delivery') : formatPrice(delivery, currencySymbol)}
            </span>
          </div>
          {!isFreeDelivery && freeDeliveryThreshold > 0 && (
            <div className="text-center text-sm text-primary-600 bg-primary-50 rounded-xl py-2 dark:bg-primary-900/30 dark:text-primary-400">
              <span className="font-medium">{t('min_order_free')}</span>{' '}
              {formatPrice(freeDeliveryThreshold, currencySymbol)}
            </div>
          )}
          <div className="border-t border-primary pt-3 flex justify-between">
            <span className="font-arabic text-xl font-bold text-primary">{t('total')}</span>
            <span className="font-arabic text-xl font-bold text-primary-600 dark:text-primary-400">
              {formatPrice(total, currencySymbol)}
            </span>
          </div>
        </div>

        <Link
          to="/checkout"
          className="block w-full py-4 bg-primary-500 text-white rounded-xl font-bold text-lg text-center hover:bg-primary-600 transition-colors flex items-center justify-center gap-2"
        >
          <Truck className="w-5 h-5" />
          {t('proceed_to_checkout')}
        </Link>

        <button
          onClick={clearCart}
          className="mt-3 w-full py-3 text-secondary hover:text-red-600 font-medium text-sm flex items-center justify-center gap-2"
        >
          <Trash2 className="w-4 h-4" />
          {t('clear_cart')}
        </button>
      </div>
    </div>
  );
}

function CartItemCard({
  cartItem,
  currencySymbol,
  onUpdateQuantity,
  onRemove,
}: {
  cartItem: { item: any; quantity: number; notes?: string };
  currencySymbol: string;
  onUpdateQuantity: (itemId: string, quantity: number, notes?: string) => void;
  onRemove: (itemId: string, notes?: string) => void;
}) {
  const { t } = useTranslation();
  const { item, quantity, notes } = cartItem;
  const name = item.name; // Will use i18n for display
  const itemTotal = item.price * quantity;

  return (
    <div className="bg-card rounded-2xl border border-primary p-4 flex gap-3">
      {item.image_url && (
        <img
          src={item.image_url}
          alt={name}
          className="w-20 h-20 rounded-xl object-cover flex-shrink-0"
          loading="lazy"
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-arabic font-bold text-primary text-base">{name}</h3>
            <span className="font-arabic font-bold text-primary-600 dark:text-primary-400 text-lg whitespace-nowrap">
              {formatPrice(itemTotal, currencySymbol)}
            </span>
          </div>
          {notes && (
            <p className="text-xs text-primary-600 bg-primary-50 px-2 py-1 rounded-lg mt-1 inline-block dark:bg-primary-900/30 dark:text-primary-400">
              📝 {notes}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between mt-3 pt-3 border-t border-primary">
          <div className="flex items-center gap-2 bg-tertiary rounded-xl px-3 py-1.5">
            <button
              onClick={() => onUpdateQuantity(item.id, quantity - 1, notes)}
              className="p-1.5 text-secondary hover:text-primary hover:bg-primary-50 dark:hover:bg-primary-900/30 rounded-lg transition-colors"
              aria-label={`${t('quantity')} -`}
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="font-bold text-primary w-8 text-center">{quantity}</span>
            <button
              onClick={() => onUpdateQuantity(item.id, quantity + 1, notes)}
              className="p-1.5 text-secondary hover:text-primary hover:bg-primary-50 dark:hover:bg-primary-900/30 rounded-lg transition-colors"
              aria-label={`${t('quantity')} +`}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => onRemove(item.id, notes)}
            className="p-2 text-secondary hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-xl transition-colors"
            aria-label={t('remove')}
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}