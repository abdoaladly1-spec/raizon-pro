import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../lib/utils';
import { Search, Grid, List } from 'lucide-react';
import { useMenu } from '../hooks/useMenu';
import { MenuCategory } from '../components/MenuCategory';
import { MenuItem } from '../components/MenuItem';

export function MenuPage() {
  const { t, i18n } = useTranslation();
  const {
    categories,
    items,
    isLoading,
    error,
    selectedCategory,
    setSelectedCategory,
    refetch,
  } = useMenu();
  const isArabic = i18n.language === 'ar';

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredItems = items.filter(item => {
    const name = isArabic ? item.name : item.name_en;
    const desc = isArabic ? (item.description || '') : (item.description_en || '');
    const query = searchQuery.toLowerCase();
    return name.toLowerCase().includes(query) || desc.toLowerCase().includes(query);
  });

  if (isLoading && categories.length === 0) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse space-y-4">
          <div className="h-12 bg-dark-100 rounded-xl" />
          <div className="h-14 bg-dark-100 rounded-xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-64 bg-dark-100 rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-16">
        <div className="w-20 h-20 mx-auto mb-4 bg-red-100 rounded-2xl flex items-center justify-center">
          <svg className="w-10 h-10 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h2 className="font-arabic text-xl font-bold text-dark-900 mb-2">{t('error_loading')}</h2>
        <p className="text-dark-500 mb-6">{error}</p>
        <button
          onClick={refetch}
          className="px-6 py-3 bg-primary-500 text-white rounded-xl font-medium hover:bg-primary-600 transition-colors"
        >
          {t('error_try_again')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-2">
        <div>
          <h1 className="font-arabic text-2xl font-bold text-dark-900">{t('menu_title')}</h1>
          <p className="text-dark-500 mt-1">{t('menu_subtitle')}</p>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-400" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={t('search')}
            className="w-full pl-12 pr-4 py-2.5 bg-white border border-dark-200 rounded-xl text-dark-900 placeholder-dark-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-colors"
            aria-label={t('search')}
          />
        </div>
      </div>

      {/* Categories */}
      <div className="overflow-x-auto pb-4 -mx-4 px-4" role="tablist" aria-label={t('categories')}>
        <div className="flex gap-3 min-w-max">
          {categories.map(category => (
            <MenuCategory
              key={category.id}
              category={category}
              isActive={selectedCategory === category.id}
              onClick={() => setSelectedCategory(category.id)}
            />
          ))}
        </div>
      </div>

      {/* View Mode Toggle */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 bg-white rounded-xl border border-dark-200 p-1" role="group" aria-label={t('categories')}>
          <button
            onClick={() => setViewMode('grid')}
            className={cn(
              'p-2 rounded-lg transition-colors',
              viewMode === 'grid' ? 'bg-primary-500 text-white' : 'text-dark-500 hover:text-dark-700'
            )}
            aria-pressed={viewMode === 'grid'}
            aria-label="Grid view"
          >
            <Grid className="w-5 h-5" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={cn(
              'p-2 rounded-lg transition-colors',
              viewMode === 'list' ? 'bg-primary-500 text-white' : 'text-dark-500 hover:text-dark-700'
            )}
            aria-pressed={viewMode === 'list'}
            aria-label="List view"
          >
            <List className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Items Grid/List */}
      {filteredItems.length === 0 ? (
        <div className="text-center py-16">
          <Search className="w-16 h-16 mx-auto text-dark-300 mb-4" />
          <h3 className="font-arabic text-xl font-bold text-dark-700 mb-2">
            {searchQuery
              ? (isArabic ? 'لا توجد نتائج للبحث' : 'No search results')
              : (isArabic ? 'لا توجد أصناف في هذا القسم' : 'No items in this category')}
          </h3>
          <p className="text-dark-500">
            {searchQuery
              ? (isArabic ? 'جرب كلمات بحث مختلفة' : 'Try different search terms')
              : (isArabic ? 'اختر قسماً آخر أو تواصل مع الإدارة' : 'Select another category or contact admin')}
          </p>
        </div>
      ) : (
        viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredItems.map(item => (
              <MenuItem key={item.id} item={item} variant="grid" />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map(item => (
              <MenuItem key={item.id} item={item} variant="list" />
            ))}
          </div>
        )
      )}

      {/* Bottom spacing for fixed footer */}
      <div className="h-24 md:h-0" />
    </div>
  );
}