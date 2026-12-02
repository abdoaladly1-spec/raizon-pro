import { MenuItem as MenuItemType } from '../lib/types';
import { cn, formatPrice } from '../lib/utils';
import { useTranslation } from 'react-i18next';
import { Plus, Minus, Star, Clock, Flame, AlertTriangle } from 'lucide-react';
import { useCart } from '../hooks/useCart';

interface MenuItemProps {
  item: MenuItemType;
  variant?: 'grid' | 'list' | 'popular';
  onAddToCart?: (item: MenuItemType) => void;
}

export function MenuItem({ item, variant = 'grid', onAddToCart }: MenuItemProps) {
  const { t, i18n } = useTranslation();
  const { addToCart, updateQuantity, removeItem, getItemQuantity } = useCart();
  const isArabic = i18n.language === 'ar';
  const quantity = getItemQuantity(item.id);
  const inCart = quantity > 0;

  const handleAddToCart = () => {
    if (onAddToCart) {
      onAddToCart(item);
    } else {
      addToCart(item, 1);
    }
  };

  const handleIncrement = () => {
    updateQuantity(item.id, quantity + 1);
  };

  const handleDecrement = () => {
    if (quantity <= 1) {
      removeItem(item.id);
    } else {
      updateQuantity(item.id, quantity - 1);
    }
  };

  const name = isArabic ? item.name : item.name_en;
  const description = isArabic ? (item.description || '') : (item.description_en || '');

  if (variant === 'popular') {
    return (
      <div className="group relative bg-white rounded-2xl overflow-hidden border border-dark-200 hover:border-primary-300 hover:shadow-lg transition-all duration-300 flex flex-col">
        {item.image_url && (
          <div className="relative h-32 w-full overflow-hidden">
            <img
              src={item.image_url}
              alt={name}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              loading="lazy"
            />
            {item.is_popular && (
              <span className="absolute top-2 left-2 bg-primary-500 text-white text-xs font-bold px-2 py-1 rounded-full flex items-center gap-1">
                <Star className="w-3 h-3" />
                {t('popular_badge')}
              </span>
            )}
            {!item.is_available && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                <span className="bg-white/90 text-dark-700 px-4 py-2 rounded-lg font-medium">
                  {t('item_unavailable')}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex-1 flex flex-col p-4">
          <h3 className="font-arabic font-bold text-dark-900 text-base mb-1 line-clamp-1">{name}</h3>
          {description && (
            <p className="text-dark-500 text-xs mb-3 line-clamp-2 flex-1">{description}</p>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-dark-100">
            <span className="font-arabic font-bold text-primary-600 text-lg">
              {formatPrice(item.price)}
            </span>

            {inCart ? (
              <div className="flex items-center gap-2 bg-primary-50 border border-primary-200 rounded-xl px-3 py-1.5">
                <button
                  onClick={handleDecrement}
                  className="p-1 text-primary-600 hover:bg-primary-100 rounded-lg transition-colors"
                  aria-label={t('quantity') + ' -'}
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-bold text-primary-700 w-8 text-center">{quantity}</span>
                <button
                  onClick={handleIncrement}
                  className="p-1 text-primary-600 hover:bg-primary-100 rounded-lg transition-colors"
                  aria-label={t('quantity') + ' +'}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleAddToCart}
                disabled={!item.is_available}
                className={cn(
                  'px-4 py-2 rounded-xl font-medium text-sm transition-all duration-200 flex items-center gap-1.5',
                  item.is_available
                    ? 'bg-primary-500 text-white hover:bg-primary-600 hover:shadow-lg hover:shadow-primary-500/25'
                    : 'bg-dark-200 text-dark-400 cursor-not-allowed'
                )}
                aria-label={item.is_available ? `${t('add_to_cart')} ${name}` : t('item_unavailable')}
              >
                <Plus className="w-4 h-4" />
                <span>{t('add_to_cart')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'list') {
    return (
      <div className="group flex items-center gap-4 p-4 bg-white rounded-2xl border border-dark-200 hover:border-primary-300 hover:shadow-md transition-all duration-300">
        {item.image_url && (
          <div className="relative w-20 h-20 rounded-xl overflow-hidden flex-shrink-0">
            <img
              src={item.image_url}
              alt={name}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
            />
            {!item.is_available && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                <span className="text-white text-xs font-medium px-2 py-1 rounded">
                  {t('item_unavailable')}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-arabic font-bold text-dark-900 text-base">{name}</h3>
              {description && (
                <p className="text-dark-500 text-sm mt-1 line-clamp-2">{description}</p>
              )}
              <div className="flex items-center gap-3 mt-2 text-xs text-dark-500">
                {item.prep_time_minutes && (
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {item.prep_time_minutes} {t('minutes')}
                  </span>
                )}
                {item.calories && (
                  <span className="flex items-center gap-1">
                    <Flame className="w-3 h-3" />
                    {item.calories} {t('calories')}
                  </span>
                )}
                {item.allergens && item.allergens.length > 0 && (
                  <span className="flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {item.allergens.join(', ')}
                  </span>
                )}
              </div>
            </div>
            <span className="font-arabic font-bold text-primary-600 text-lg whitespace-nowrap">
              {formatPrice(item.price)}
            </span>
          </div>
        </div>

        <div className="flex-shrink-0">
          {inCart ? (
            <div className="flex items-center gap-2 bg-primary-50 border border-primary-200 rounded-xl px-3 py-1.5">
              <button
                onClick={handleDecrement}
                className="p-1 text-primary-600 hover:bg-primary-100 rounded-lg transition-colors"
                aria-label={t('quantity') + ' -'}
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-bold text-primary-700 w-8 text-center">{quantity}</span>
              <button
                onClick={handleIncrement}
                className="p-1 text-primary-600 hover:bg-primary-100 rounded-lg transition-colors"
                aria-label={t('quantity') + ' +'}
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={handleAddToCart}
              disabled={!item.is_available}
              className={cn(
                'px-5 py-2.5 rounded-xl font-medium text-sm transition-all duration-200 flex items-center gap-1.5 whitespace-nowrap',
                item.is_available
                  ? 'bg-primary-500 text-white hover:bg-primary-600 hover:shadow-lg hover:shadow-primary-500/25'
                  : 'bg-dark-200 text-dark-400 cursor-not-allowed'
              )}
              aria-label={item.is_available ? `${t('add_to_cart')} ${name}` : t('item_unavailable')}
            >
              <Plus className="w-4 h-4" />
              <span>{t('add_to_cart')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Grid variant (default)
  return (
    <div className="group relative bg-white rounded-2xl overflow-hidden border border-dark-200 hover:border-primary-300 hover:shadow-xl transition-all duration-300 flex flex-col h-full">
      {item.image_url && (
        <div className="relative h-40 w-full overflow-hidden">
          <img
            src={item.image_url}
            alt={name}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
          {item.is_popular && (
            <span className="absolute top-2 right-2 bg-primary-500 text-white text-xs font-bold px-2 py-1 rounded-full flex items-center gap-1">
              <Star className="w-3 h-3" />
              {t('popular_badge')}
            </span>
          )}
          {!item.is_available && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <span className="bg-white/90 text-dark-700 px-4 py-2 rounded-lg font-medium">
                {t('item_unavailable')}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="flex-1 flex flex-col p-4">
        <h3 className="font-arabic font-bold text-dark-900 text-base mb-1 line-clamp-1">{name}</h3>
        {description && (
          <p className="text-dark-500 text-sm mb-3 line-clamp-2 flex-1">{description}</p>
        )}

        <div className="flex items-center gap-2 text-xs text-dark-500 mb-3">
          {item.prep_time_minutes && (
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {item.prep_time_minutes} {t('minutes')}
            </span>
          )}
          {item.calories && (
            <span className="flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              {item.calories} {t('calories')}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-dark-100">
          <span className="font-arabic font-bold text-primary-600 text-xl">
            {formatPrice(item.price)}
          </span>

          {inCart ? (
            <div className="flex items-center gap-2 bg-primary-50 border border-primary-200 rounded-xl px-3 py-2">
              <button
                onClick={handleDecrement}
                className="p-1.5 text-primary-600 hover:bg-primary-100 rounded-lg transition-colors"
                aria-label={t('quantity') + ' -'}
              >
                <Minus className="w-4.5 h-4.5" />
              </button>
              <span className="font-bold text-primary-700 w-10 text-center text-base">{quantity}</span>
              <button
                onClick={handleIncrement}
                className="p-1.5 text-primary-600 hover:bg-primary-100 rounded-lg transition-colors"
                aria-label={t('quantity') + ' +'}
              >
                <Plus className="w-4.5 h-4.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={handleAddToCart}
              disabled={!item.is_available}
              className={cn(
                'px-5 py-2.5 rounded-xl font-medium text-sm transition-all duration-200 flex items-center gap-1.5',
                item.is_available
                  ? 'bg-primary-500 text-white hover:bg-primary-600 hover:shadow-lg hover:shadow-primary-500/25'
                  : 'bg-dark-200 text-dark-400 cursor-not-allowed'
              )}
              aria-label={item.is_available ? `${t('add_to_cart')} ${name}` : t('item_unavailable')}
            >
              <Plus className="w-4.5 h-4.5" />
              <span>{t('add_to_cart')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}