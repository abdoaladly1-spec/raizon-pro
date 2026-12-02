import { Order, RestaurantSettings } from './types';

export function formatPrice(price: number, currencySymbol: string = 'ج.م'): string {
  return `${price.toLocaleString('ar-EG')} ${currencySymbol}`;
}

export function formatOrderForWhatsApp(
  order: Order,
  settings: RestaurantSettings,
  language: 'ar' | 'en' = 'ar'
): string {
  const isArabic = language === 'ar';
  const rtl = isArabic ? '‏' : '';
  const ltr = isArabic ? '‎' : '';

  const orderTypeLabels = {
    'dine-in': isArabic ? 'استلام داخل المطعم' : 'Dine In',
    'takeaway': isArabic ? 'استلام من المطعم' : 'Takeaway',
    'delivery': isArabic ? 'توصيل' : 'Delivery',
  };

  const statusLabels = {
    pending: isArabic ? 'قيد الانتظار' : 'Pending',
    confirmed: isArabic ? 'تم التأكيد' : 'Confirmed',
    preparing: isArabic ? 'قيد التحضير' : 'Preparing',
    ready: isArabic ? 'جاهز للاستلام' : 'Ready',
    completed: isArabic ? 'مكتمل' : 'Completed',
    cancelled: isArabic ? 'ملغي' : 'Cancelled',
  };

  const now = new Date();
  const timeStr = now.toLocaleTimeString(isArabic ? 'ar-EG' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const dateStr = now.toLocaleDateString(isArabic ? 'ar-EG' : 'en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  let message = `${rtl}🍽️ *${isArabic ? 'طلب جديد' : 'New Order'} - ${settings.name}${rtl}*\n\n`;

  message += `${rtl}👤 *${isArabic ? 'العميل' : 'Customer'}:${ltr} ${order.customer.name}${rtl}*\n`;
  message += `${rtl}📱 *${isArabic ? 'الهاتف' : 'Phone'}:${ltr} ${order.customer.phone}${rtl}*\n`;

  if (order.customer.order_type === 'delivery' && order.customer.address) {
    message += `${rtl}🏠 *${isArabic ? 'العنوان' : 'Address'}:${ltr} ${order.customer.address}${rtl}*\n`;
  }

  message += `${rtl}🍽️ *${isArabic ? 'نوع الطلب' : 'Order Type'}:${ltr} ${orderTypeLabels[order.customer.order_type]}${rtl}*\n`;

  if (order.customer.order_type === 'dine-in' && order.customer.table_number) {
    message += `${rtl}🪑 *${isArabic ? 'رقم الطاولة' : 'Table'}:${ltr} ${order.customer.table_number}${rtl}*\n`;
  }

  message += `${rtl}─────────────────${rtl}*\n`;
  message += `${rtl}🧾 *${isArabic ? 'تفاصيل الطلب' : 'Order Details'}:${rtl}*\n\n`;

  order.items.forEach((cartItem, index) => {
    const itemTotal = cartItem.item.price * cartItem.quantity;
    message += `${rtl}${index + 1}x ${cartItem.item[isArabic ? 'name' : 'name_en']} ${ltr}${formatPrice(cartItem.item.price, settings.currency_symbol)} x ${cartItem.quantity} = ${formatPrice(itemTotal, settings.currency_symbol)}${rtl}*\n`;

    if (cartItem.notes) {
      message += `${rtl}   📝 ${cartItem.notes}${rtl}\n`;
    }
  });

  message += `${rtl}─────────────────${rtl}*\n`;
  message += `${rtl}💰 *${isArabic ? 'الإجمالي' : 'Total'}:${ltr} ${formatPrice(order.total, settings.currency_symbol)}${rtl}*\n`;
  message += `${rtl}⏰ *${isArabic ? 'الوقت' : 'Time'}:${ltr} ${timeStr} | ${dateStr}${rtl}*\n`;
  message += `${rtl}📋 *${isArabic ? 'حالة الطلب' : 'Status'}:${ltr} ${statusLabels[order.status]}${rtl}*\n\n`;

  message += `${rtl}🏪 ${settings.name} | ${settings.phone}${rtl}`;

  return message;
}

export function generateWhatsAppUrl(
  phoneNumber: string,
  message: string
): string {
  const cleanPhone = phoneNumber.replace(/[^0-9]/g, '');
  const encodedMessage = encodeURIComponent(message);
  return `https://wa.me/${cleanPhone}?text=${encodedMessage}`;
}

export function openWhatsAppOrder(
  order: Order,
  settings: RestaurantSettings,
  language: 'ar' | 'en' = 'ar'
): void {
  const message = formatOrderForWhatsApp(order, settings, language);
  const url = generateWhatsAppUrl(settings.whatsapp_number, message);
  window.open(url, '_blank');
}