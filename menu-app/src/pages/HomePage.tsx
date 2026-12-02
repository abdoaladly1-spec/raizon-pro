import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '../lib/utils';
import { Utensils, Star, Truck, Clock, Zap } from 'lucide-react';
import { useMenu } from '../hooks/useMenu';
import { MenuItem } from '../components/MenuItem';

export function HomePage() {
  const { t, i18n } = useTranslation();
  const { popularItems, isLoading: popularLoading } = useMenu();
  const isArabic = i18n.language === 'ar';

  const features = [
    { icon: Utensils, title: isArabic ? 'منيو متنوع' : 'Diverse Menu', desc: isArabic ? 'تشكيلة واسعة من أشهى الأطباق' : 'Wide variety of delicious dishes' },
    { icon: Zap, title: isArabic ? 'طلب سريع' : 'Quick Order', desc: isArabic ? 'أضف للسلة وأتمم طلبك في ثوانٍ' : 'Add to cart and checkout in seconds' },
    { icon: Truck, title: isArabic ? 'توصيل سريع' : 'Fast Delivery', desc: isArabic ? 'يصل طلبك ساخناً وفي الموعد' : 'Your order arrives hot and on time' },
    { icon: Clock, title: isArabic ? 'متاح 24/7' : 'Available 24/7', desc: isArabic ? 'اطلب أي وقت، نحن هنا لخدمتك' : 'Order anytime, we are here to serve' },
  ];

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 p-6 md:p-10">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 bg-white/20 px-4 py-2 rounded-full text-white text-sm font-medium mb-4 backdrop-blur-sm">
            <Star className="w-4 h-4" />
            <span>{isArabic ? 'أفضل تجربة طعام' : 'Best Food Experience'}</span>
          </div>
          <h1 className="font-arabic text-4xl md:text-5xl font-bold text-white mb-4 leading-tight">
            {isArabic ? 'اطلب أطعمتك المفضلة' : 'Order Your Favorite Food'}
            <br />
            <span className="text-primary-100 font-normal">{isArabic ? 'بلمسة زر' : 'At Your Fingertips'}</span>
          </h1>
          <p className="text-primary-100 text-lg mb-8 max-w-md">
            {isArabic
              ? 'منيو رقمي ذكي للمطاعم والكافيهات. اطلب، ادفع، واستمتع - كل ذلك من مكانك.'
              : 'Smart digital menu for restaurants and cafes. Order, pay, and enjoy - all from your place.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/menu"
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-white text-primary-600 rounded-xl font-bold text-lg hover:bg-primary-50 transition-colors shadow-lg"
            >
              <Utensils className="w-5 h-5" />
              <span>{isArabic ? 'استعرض المنيو' : 'Browse Menu'}</span>
            </Link>
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-white/10 text-white rounded-xl font-bold text-lg hover:bg-white/20 transition-colors border border-white/30 backdrop-blur-sm"
            >
              <span>{isArabic ? 'السلة' : 'Cart'}</span>
            </Link>
          </div>
        </div>

        {/* Decorative elements */}
        <div className="absolute top-0 right-0 w-72 h-72 bg-white/10 rounded-full blur-3xl -translate-x-1/2 translate-y-1/2" aria-hidden="true" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-white/5 rounded-full blur-3xl translate-x-1/2 -translate-y-1/2" aria-hidden="true" />
      </section>

      {/* Features */}
      <section aria-labelledby="features-heading">
        <h2 id="features-heading" className="sr-only">{isArabic ? 'لماذا تختارنا' : 'Why Choose Us'}</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {features.map((feature, index) => (
            <article
              key={index}
              className="group bg-white rounded-2xl p-5 border border-dark-200 hover:border-primary-300 hover:shadow-lg transition-all duration-300 text-center"
            >
              <div className={cn(
                'w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center transition-all duration-300',
                'bg-primary-50 text-primary-600 group-hover:bg-primary-500 group-hover:text-white'
              )}>
                <feature.icon className="w-7 h-7" />
              </div>
              <h3 className="font-arabic font-bold text-dark-900 mb-1">{feature.title}</h3>
              <p className="text-dark-500 text-sm">{feature.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Popular Items */}
      <section aria-labelledby="popular-heading">
        <div className="flex items-center justify-between mb-6">
          <h2 id="popular-heading" className="font-arabic text-2xl font-bold text-dark-900 flex items-center gap-2">
            <Star className="w-6 h-6 text-primary-500" />
            {t('popular')}
          </h2>
          <Link
            to="/menu"
            className="text-primary-600 font-medium text-sm hover:text-primary-700 flex items-center gap-1"
          >
            <span>{isArabic ? 'عرض الكل' : 'View All'}</span>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        {popularLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="animate-pulse bg-white rounded-2xl border border-dark-200 overflow-hidden">
                <div className="h-40 bg-dark-100" />
                <div className="p-4 space-y-3">
                  <div className="h-6 bg-dark-100 rounded w-3/4" />
                  <div className="h-4 bg-dark-100 rounded w-1/2" />
                  <div className="h-8 bg-dark-100 rounded w-1/4" />
                </div>
              </div>
            ))}
          </div>
        ) : popularItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {popularItems.slice(0, 8).map(item => (
              <MenuItem key={item.id} item={item} variant="popular" />
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <Utensils className="w-16 h-16 mx-auto text-dark-300 mb-4" />
            <h3 className="font-arabic text-xl font-bold text-dark-700 mb-2">
              {isArabic ? 'لا توجد أصناف شائعة حالياً' : 'No popular items at the moment'}
            </h3>
            <p className="text-dark-500">
              {isArabic ? 'سيتم عرض الأصناف الأكثر طلباً هنا' : 'Most ordered items will appear here'}
            </p>
          </div>
        )}
      </section>

      {/* CTA Section */}
      <section className="bg-white rounded-3xl border border-dark-200 p-8 md:p-12 text-center">
        <h2 className="font-arabic text-2xl md:text-3xl font-bold text-dark-900 mb-4">
          {isArabic ? 'جاهز للطلب؟' : 'Ready to Order?'}
        </h2>
        <p className="text-dark-500 text-lg mb-8 max-w-xl mx-auto">
          {isArabic
            ? 'اختر من قائمتنا المتنوعة واستمتع بتجربة طلب سلسة وسريعة'
            : 'Choose from our diverse menu and enjoy a smooth, fast ordering experience'}
        </p>
        <Link
          to="/menu"
          className="inline-flex items-center gap-2 px-8 py-4 bg-primary-500 text-white rounded-xl font-bold text-lg hover:bg-primary-600 transition-colors shadow-lg hover:shadow-primary-500/25"
        >
          <Utensils className="w-6 h-6" />
          <span>{isArabic ? 'ابدأ طلبك الآن' : 'Start Your Order Now'}</span>
        </Link>
      </section>
    </div>
  );
}