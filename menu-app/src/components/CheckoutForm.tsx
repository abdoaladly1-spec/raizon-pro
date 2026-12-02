import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { cn, formatPrice, calculateOrderTotal, generateOrderId, validatePhone } from '../lib/utils';
import { openWhatsAppOrder } from '../lib/whatsapp';
import { Truck, Utensils, Home, User, Phone, MapPin, Hash, AlertCircle, CheckCircle, Loader2, MessageSquare, ShoppingBag } from 'lucide-react';
import { useCart } from '../hooks/useCart';
import { RestaurantSettings, CustomerInfo, Order } from '../lib/types';
import { setCustomerInfo } from '../lib/cookies';

interface CheckoutFormProps {
  settings?: RestaurantSettings | null;
}

export function CheckoutForm({ settings }: CheckoutFormProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { cart, clearCart } = useCart();
  const isArabic = i18n.language === 'ar';

  const [orderType, setOrderType] = useState<'dine-in' | 'takeaway' | 'delivery'>('dine-in');
  const [formData, setFormData] = useState<CustomerInfo>({
    name: '',
    phone: '',
    address: '',
    table_number: undefined,
    order_type: 'dine-in',
  });
  const [errors, setErrors] = useState<Partial<CustomerInfo>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [lastOrderId, setLastOrderId] = useState<string | null>(null);

  // Load saved customer info
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem('flare_customer') || '{}');
    if (saved.name || saved.phone) {
      setFormData(prev => ({ ...prev, ...saved }));
    }
  }, []);

  // Calculate totals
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

  const validateForm = (): boolean => {
    const newErrors: Partial<CustomerInfo> = {};

    if (!formData.name.trim()) {
      newErrors.name = t('name_required');
    }

    if (!formData.phone.trim()) {
      newErrors.phone = t('phone_required');
    } else if (!validatePhone(formData.phone)) {
      newErrors.phone = t('phone_invalid');
    }

    if (orderType === 'delivery' && !formData.address?.trim()) {
      newErrors.address = t('address_required');
    }

    if (orderType === 'dine-in' && !formData.table_number) {
      newErrors.table_number = t('table_required') as any;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsSubmitting(true);

    // Save customer info for future orders
    const customerToSave = { ...formData };
    localStorage.setItem('flare_customer', JSON.stringify(customerToSave));
    setCustomerInfo(customerToSave);

    // Create order object
    const order: Order = {
      id: generateOrderId(),
      customer: { ...formData, order_type: orderType },
      items: cart,
      subtotal,
      tax,
      delivery_fee: isFreeDelivery ? 0 : delivery,
      total,
      status: 'pending',
      whatsapp_sent: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // Send via WhatsApp
    if (settings) {
      openWhatsAppOrder(order, settings, isArabic ? 'ar' : 'en');
    }

    // Clear cart after successful order
    clearCart();

    setLastOrderId(order.id);
    setShowSuccess(true);
    setIsSubmitting(false);
  };

  if (showSuccess) {
    return (
      <div className="animate-fade-in max-w-md mx-auto">
        <div className="text-center py-8">
          <div className="w-24 h-24 mx-auto mb-6 bg-green-100 rounded-2xl flex items-center justify-center">
            <CheckCircle className="w-12 h-12 text-green-600" />
          </div>
          <h2 className="font-arabic text-2xl font-bold text-dark-900 mb-2">
            {t('order_sent')}
          </h2>
          <p className="text-dark-500 mb-6">{t('order_sent_message')}</p>

          <div className="bg-primary-50 border border-primary-200 rounded-2xl p-5 mb-6 text-right">
            <div className="flex justify-between mb-2">
              <span className="text-dark-600">{t('order_number')}</span>
              <span className="font-arabic font-bold text-primary-700 font-mono">{lastOrderId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-dark-600">{t('total')}</span>
              <span className="font-arabic font-bold text-primary-600 text-lg">{formatPrice(total, currencySymbol)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={() => {
                setShowSuccess(false);
                navigate('/menu');
              }}
              className="w-full py-4 bg-primary-500 text-white rounded-xl font-bold text-lg hover:bg-primary-600 transition-colors flex items-center justify-center gap-2"
            >
              <Utensils className="w-5 h-5" />
              {t('new_order')}
            </button>
            <button
              onClick={() => {
                setShowSuccess(false);
                navigate('/');
              }}
              className="w-full py-3 text-dark-600 hover:text-dark-900 font-medium flex items-center justify-center gap-2"
            >
              <Home className="w-5 h-5" />
              {t('home')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const orderTypes = [
    { value: 'dine-in', label: t('dine_in'), icon: Utensils },
    { value: 'takeaway', label: t('takeaway'), icon: Home },
    { value: 'delivery', label: t('delivery'), icon: Truck },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {/* Order Type Selector */}
      <div>
        <label className="block text-sm font-medium text-dark-700 mb-3">{t('order_type')}</label>
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label={t('order_type')}>
          {orderTypes.map(({ value, label, icon: Icon }) => (
            <label
              key={value}
              className={cn(
                'relative cursor-pointer',
                orderType === value ? 'ring-2 ring-primary-500' : ''
              )}
            >
              <input
                type="radio"
                name="orderType"
                value={value}
                checked={orderType === value}
                onChange={() => {
                  const orderTypeValue = value as 'dine-in' | 'takeaway' | 'delivery';
                  setOrderType(orderTypeValue);
                  setFormData(prev => ({ ...prev, order_type: orderTypeValue }));
                  if (value !== 'dine-in') setFormData(prev => ({ ...prev, table_number: undefined }));
                  if (value !== 'delivery') setFormData(prev => ({ ...prev, address: '' }));
                }}
                className="sr-only"
                aria-label={label}
              />
              <div className={cn(
                'p-4 rounded-2xl border-2 transition-all duration-300 text-center',
                orderType === value
                  ? 'bg-primary-50 border-primary-500'
                  : 'bg-white border-dark-200 hover:border-primary-300 hover:bg-primary-50'
              )}>
                <div className={cn(
                  'w-12 h-12 mx-auto mb-3 rounded-xl flex items-center justify-center transition-colors',
                  orderType === value
                    ? 'bg-primary-500 text-white'
                    : 'bg-dark-100 text-dark-600'
                )}>
                  <Icon className="w-6 h-6" />
                </div>
                <span className={cn('font-medium', orderType === value ? 'text-primary-700' : 'text-dark-700')}>
                  {label}
                </span>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Form Fields */}
      <div className="space-y-4">
        {/* Name */}
        <div>
          <label htmlFor="name" className="block text-sm font-medium text-dark-700 mb-2">
            {t('full_name')} <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-400" aria-hidden="true" />
            <input
              id="name"
              type="text"
              value={formData.name}
              onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
              onBlur={() => {
                if (!formData.name.trim()) setErrors(prev => ({ ...prev, name: t('name_required') }));
                else setErrors(prev => { const { name, ...rest } = prev; return rest; });
              }}
              placeholder={t('full_name_placeholder')}
              className={cn(
                'w-full pl-12 pr-4 py-3.5 rounded-xl border transition-colors',
                'text-dark-900 placeholder-dark-400',
                errors.name ? 'border-red-500 focus:ring-red-500' : 'border-dark-200 focus:border-primary-500 focus:ring-primary-500'
              )}
              autoComplete="name"
              required
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? 'name-error' : undefined}
            />
          </div>
          {errors.name && (
            <p id="name-error" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              {errors.name}
            </p>
          )}
        </div>

        {/* Phone */}
        <div>
          <label htmlFor="phone" className="block text-sm font-medium text-dark-700 mb-2">
            {t('phone')} <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-400" aria-hidden="true" />
            <input
              id="phone"
              type="tel"
              value={formData.phone}
              onChange={e => setFormData(prev => ({ ...prev, phone: e.target.value }))}
              onBlur={() => {
                if (!formData.phone.trim()) setErrors(prev => ({ ...prev, phone: t('phone_required') }));
                else if (!validatePhone(formData.phone)) setErrors(prev => ({ ...prev, phone: t('phone_invalid') }));
                else setErrors(prev => { const { phone, ...rest } = prev; return rest; });
              }}
              placeholder={t('phone_placeholder')}
              className={cn(
                'w-full pl-12 pr-4 py-3.5 rounded-xl border transition-colors',
                'text-dark-900 placeholder-dark-400',
                errors.phone ? 'border-red-500 focus:ring-red-500' : 'border-dark-200 focus:border-primary-500 focus:ring-primary-500'
              )}
              autoComplete="tel"
              required
              aria-invalid={!!errors.phone}
              aria-describedby={errors.phone ? 'phone-error' : undefined}
              dir="ltr"
            />
          </div>
          {errors.phone && (
            <p id="phone-error" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              {errors.phone}
            </p>
          )}
        </div>

        {/* Address - only for delivery */}
        {orderType === 'delivery' && (
          <div>
            <label htmlFor="address" className="block text-sm font-medium text-dark-700 mb-2">
              {t('address')} <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <MapPin className="absolute left-4 top-4 w-5 h-5 text-dark-400" aria-hidden="true" />
              <textarea
                id="address"
                value={formData.address || ''}
                onChange={e => setFormData(prev => ({ ...prev, address: e.target.value }))}
                onBlur={() => {
                  if (!formData.address?.trim()) setErrors(prev => ({ ...prev, address: t('address_required') }));
                  else setErrors(prev => { const { address, ...rest } = prev; return rest; });
                }}
                placeholder={t('address_placeholder')}
                rows={3}
                className={cn(
                  'w-full pl-12 pr-4 py-3.5 rounded-xl border transition-colors resize-none',
                  'text-dark-900 placeholder-dark-400',
                  errors.address ? 'border-red-500 focus:ring-red-500' : 'border-dark-200 focus:border-primary-500 focus:ring-primary-500'
                )}
                required
                aria-invalid={!!errors.address}
                aria-describedby={errors.address ? 'address-error' : undefined}
              />
            </div>
            {errors.address && (
              <p id="address-error" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errors.address}
              </p>
            )}
          </div>
        )}

        {/* Table Number - only for dine-in */}
        {orderType === 'dine-in' && (
          <div>
            <label htmlFor="table" className="block text-sm font-medium text-dark-700 mb-2">
              {t('table_number')} <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Hash className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-400" aria-hidden="true" />
              <input
                id="table"
                type="number"
                min="1"
                max="999"
                value={formData.table_number || ''}
                onChange={e => setFormData(prev => ({ ...prev, table_number: e.target.value ? parseInt(e.target.value) : undefined }))}
                onBlur={() => {
                  if (!formData.table_number) setErrors(prev => ({ ...prev, table_number: t('table_required') as any }));
                  else setErrors(prev => { const { table_number, ...rest } = prev; return rest; });
                }}
                placeholder={t('table_number_placeholder')}
                className={cn(
                  'w-full pl-12 pr-4 py-3.5 rounded-xl border transition-colors',
                  'text-dark-900 placeholder-dark-400 text-center',
                  errors.table_number ? 'border-red-500 focus:ring-red-500' : 'border-dark-200 focus:border-primary-500 focus:ring-primary-500'
                )}
                required
                aria-invalid={!!errors.table_number}
                aria-describedby={errors.table_number ? 'table-error' : undefined}
              />
            </div>
            {errors.table_number && (
              <p id="table-error" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errors.table_number}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Order Summary */}
      <div className="bg-white rounded-2xl border border-dark-200 p-5">
        <h3 className="font-arabic font-bold text-dark-900 mb-4 flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-primary-500" />
          {t('checkout_title')}
        </h3>

        <div className="space-y-3 mb-4">
          <div className="flex justify-between text-dark-600">
            <span>{t('subtotal')}</span>
            <span className="font-medium">{formatPrice(subtotal, currencySymbol)}</span>
          </div>
          <div className="flex justify-between text-dark-600">
            <span>{t('tax')} ({(taxRate * 100).toFixed(0)}%)</span>
            <span className="font-medium">{formatPrice(tax, currencySymbol)}</span>
          </div>
          <div className="flex justify-between text-dark-600">
            <span className="flex items-center gap-1">
              {t('delivery_fee')}
              {isFreeDelivery && (
                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                  {t('free_delivery')}
                </span>
              )}
            </span>
            <span className="font-medium">
              {isFreeDelivery ? t('free_delivery') : formatPrice(delivery, currencySymbol)}
            </span>
          </div>
          {!isFreeDelivery && freeDeliveryThreshold > 0 && (
            <div className="text-center text-sm text-primary-600 bg-primary-50 rounded-xl py-2">
              <span className="font-medium">{t('min_order_free')}</span>{' '}
              {formatPrice(freeDeliveryThreshold, currencySymbol)}
            </div>
          )}
          <div className="border-t border-dark-200 pt-3 flex justify-between">
            <span className="font-arabic text-xl font-bold text-dark-900">{t('total')}</span>
            <span className="font-arabic text-xl font-bold text-primary-600">
              {formatPrice(total, currencySymbol)}
            </span>
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting || cart.length === 0}
          className={cn(
            'w-full py-4 rounded-xl font-bold text-lg transition-all duration-200 flex items-center justify-center gap-2',
            isSubmitting
              ? 'bg-dark-300 text-dark-500 cursor-not-allowed'
              : 'bg-primary-500 text-white hover:bg-primary-600 hover:shadow-lg hover:shadow-primary-500/25'
          )}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              {t('sending')}
            </>
          ) : (
            <>
              <MessageSquare className="w-5 h-5" />
              {t('send_order_whatsapp')}
            </>
          )}
        </button>

        <p className="text-center text-xs text-dark-400 mt-3">
          {t('order_sent_message').split('.')[0]}...
        </p>
      </div>
    </form>
  );
}