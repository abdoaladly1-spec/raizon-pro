import { MenuCategory as MenuCategoryType } from '../lib/types';
import { cn } from '../lib/utils';
import { useTranslation } from 'react-i18next';

interface MenuCategoryProps {
  category: MenuCategoryType;
  isActive: boolean;
  onClick: () => void;
}

export function MenuCategory({ category, isActive, onClick }: MenuCategoryProps) {
  const { i18n } = useTranslation();
  const isArabic = i18n.language === 'ar';

  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-300',
        'border-2 font-medium text-sm whitespace-nowrap',
        isActive
          ? 'bg-primary-500 border-primary-500 text-white shadow-lg shadow-primary-500/25'
          : 'bg-white border-dark-200 text-dark-700 hover:border-primary-300 hover:text-primary-600 hover:bg-primary-50'
      )}
      aria-pressed={isActive}
      role="tab"
    >
      {category.image_url && (
        <img
          src={category.image_url}
          alt=""
          className="w-10 h-10 rounded-xl object-cover flex-shrink-0"
          loading="lazy"
        />
      )}
      <span className={cn('font-arabic', isArabic ? '' : 'font-sans')}>
        {isArabic ? category.name : category.name_en}
      </span>
    </button>
  );
}