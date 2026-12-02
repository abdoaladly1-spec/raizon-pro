import { ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu, X, ShoppingCart, Home, Utensils, Globe, ChevronDown, Sun, Moon, Monitor } from 'lucide-react';
import { cn } from '../lib/utils';
import { changeLanguage } from '../lib/i18n';
import { useCart } from '../hooks/useCart';
import { useTheme } from '../lib/theme';

interface LayoutProps {
  children: ReactNode;
  showHeader?: boolean;
  showFooter?: boolean;
}

export function Layout({ children, showHeader = true, showFooter = true }: LayoutProps) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isThemeOpen, setIsThemeOpen] = useState(false);
  const { cartCount } = useCart();
  const { theme, setTheme } = useTheme();
  const isArabic = i18n.language === 'ar';

  const navItems = [
    { path: '/', label: t('home'), icon: Home },
    { path: '/menu', label: t('menu'), icon: Utensils },
  ];

  const themeOptions = [
    { value: 'light', label: t('light_mode'), icon: Sun },
    { value: 'dark', label: t('dark_mode'), icon: Moon },
    { value: 'system', label: t('theme_system'), icon: Monitor },
  ];

  const getThemeIcon = (themeValue: string) => {
    switch (themeValue) {
      case 'light': return <Sun className="w-5 h-5" />;
      case 'dark': return <Moon className="w-5 h-5" />;
      case 'system': return <Monitor className="w-5 h-5" />;
      default: return <Monitor className="w-5 h-5" />;
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {showHeader && (
        <header className={cn(
          'fixed top-0 left-0 right-0 z-50 bg-[rgb(var(--bg-secondary))]/95 backdrop-blur-sm border-b border-primary',
          'transition-all duration-300'
        )}>
          <div className="max-w-4xl mx-auto px-4">
            <div className="flex items-center justify-between h-16">
              {/* Logo / Brand */}
              <Link to="/" className="flex items-center gap-2" aria-label={t('app_name')}>
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center">
                  <Utensils className="w-5 h-5 text-white" />
                </div>
                <span className="font-arabic font-bold text-xl text-primary hidden sm:block">
                  {t('app_name')}
                </span>
              </Link>

              {/* Desktop Navigation */}
              <nav className="hidden md:flex items-center gap-1" role="navigation" aria-label={t('menu')}>
                {navItems.map(({ path, label, icon: Icon }) => (
                  <Link
                    key={path}
                    to={path}
                    className={cn(
                      'flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200',
                      location.pathname === path
                        ? 'bg-primary-50 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400'
                        : 'text-secondary hover:text-primary hover:bg-primary-50 dark:hover:bg-primary-900/20'
                    )}
                    aria-current={location.pathname === path ? 'page' : undefined}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </Link>
                ))}
              </nav>

              {/* Right Side Actions */}
              <div className="flex items-center gap-2">
                {/* Theme Selector */}
                <div className="relative">
                  <button
                    onClick={() => setIsThemeOpen(!isThemeOpen)}
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 theme-toggle',
                      'bg-primary-50 dark:bg-primary-900/30'
                    )}
                    aria-expanded={isThemeOpen}
                    aria-haspopup="listbox"
                    aria-label={t('theme')}
                  >
                    {getThemeIcon(theme)}
                    <span className="font-medium">{themeOptions.find(o => o.value === theme)?.label || t('theme')}</span>
                    <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', isThemeOpen && 'rotate-180')} />
                  </button>

                  {isThemeOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setIsThemeOpen(false)}
                        aria-hidden="true"
                      />
                      <ul
                        className="absolute right-0 mt-2 w-40 bg-card rounded-xl shadow-lg border border-primary py-1 z-50 animate-slide-down"
                        role="listbox"
                        aria-label={t('theme')}
                      >
                        {themeOptions.map(opt => (
                          <li key={opt.value} role="option" aria-selected={theme === opt.value}>
                            <button
                              onClick={() => {
                                setTheme(opt.value as 'light' | 'dark' | 'system');
                                setIsThemeOpen(false);
                              }}
                              className={cn(
                                'w-full px-4 py-2 text-sm flex items-center gap-2 transition-colors',
                                theme === opt.value
                                  ? 'bg-primary-50 text-primary-600 font-medium dark:bg-primary-900/30 dark:text-primary-400'
                                  : 'text-secondary hover:bg-primary-50 dark:hover:bg-primary-900/20'
                              )}
                            >
                              {getThemeIcon(opt.value)}
                              <span className="font-arabic">{opt.label}</span>
                              {theme === opt.value && (
                                <svg className="w-4 h-4 text-primary-600 dark:text-primary-400" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                </svg>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>

                {/* Language Selector */}
                <div className="relative">
                  <button
                    onClick={() => setIsLangOpen(!isLangOpen)}
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 theme-toggle',
                      'bg-primary-50 dark:bg-primary-900/30'
                    )}
                    aria-expanded={isLangOpen}
                    aria-haspopup="listbox"
                    aria-label={t('language')}
                  >
                    <Globe className="w-4 h-4" />
                    <span className="font-medium">{isArabic ? 'العربية' : 'English'}</span>
                    <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', isLangOpen && 'rotate-180')} />
                  </button>

                  {isLangOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setIsLangOpen(false)}
                        aria-hidden="true"
                      />
                      <ul
                        className="absolute right-0 mt-2 w-36 bg-card rounded-xl shadow-lg border border-primary py-1 z-50 animate-slide-down"
                        role="listbox"
                        aria-label={t('language')}
                      >
                        {['ar', 'en'].map(lang => (
                          <li key={lang} role="option" aria-selected={i18n.language === lang}>
                            <button
                              onClick={() => {
                                changeLanguage(lang as 'ar' | 'en');
                                setIsLangOpen(false);
                              }}
                              className={cn(
                                'w-full px-4 py-2 text-sm flex items-center gap-2 transition-colors',
                                i18n.language === lang
                                  ? 'bg-primary-50 text-primary-600 font-medium dark:bg-primary-900/30 dark:text-primary-400'
                                  : 'text-secondary hover:bg-primary-50 dark:hover:bg-primary-900/20'
                              )}
                            >
                              <span className="font-arabic">{lang === 'ar' ? 'العربية' : 'English'}</span>
                              {i18n.language === lang && (
                                <svg className="w-4 h-4 text-primary-600 dark:text-primary-400" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                </svg>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>

                {/* Cart Button */}
                <Link
                  to="/cart"
                  className={cn(
                    'relative flex items-center justify-center p-2 rounded-xl transition-all duration-200 theme-toggle',
                    'bg-primary-50 dark:bg-primary-900/30'
                  )}
                  aria-label={t('cart')}
                >
                  <ShoppingCart className="w-5.5 h-5.5" />
                  {cartCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary-500 text-white text-xs font-bold rounded-full flex items-center justify-center animate-scale-in">
                      {cartCount > 99 ? '99+' : cartCount}
                    </span>
                  )}
                </Link>

                {/* Mobile Menu Button */}
                <button
                  onClick={() => setIsMenuOpen(!isMenuOpen)}
                  className="md:hidden p-2 rounded-xl theme-toggle"
                  aria-expanded={isMenuOpen}
                  aria-controls="mobile-menu"
                  aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
                >
                  {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                </button>
              </div>
            </div>

            {/* Mobile Menu */}
            {isMenuOpen && (
              <div
                id="mobile-menu"
                className="md:hidden py-4 animate-slide-down border-t border-primary"
                role="navigation"
                aria-label="Mobile menu"
              >
                <div className="flex flex-col gap-1">
                  {navItems.map(({ path, label, icon: Icon }) => (
                    <Link
                      key={path}
                      to={path}
                      onClick={() => setIsMenuOpen(false)}
                      className={cn(
                        'flex items-center gap-3 px-4 py-3 rounded-xl text-base font-medium transition-all duration-200',
                        location.pathname === path
                          ? 'bg-primary-50 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400'
                          : 'text-secondary hover:text-primary hover:bg-primary-50 dark:hover:bg-primary-900/20'
                      )}
                    >
                      <Icon className="w-5 h-5" />
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </header>
      )}

      <main
        className="flex-1 pt-16 pb-24 md:pb-16"
        role="main"
      >
        <div className="max-w-4xl mx-auto px-4 py-4">
          {children}
        </div>
      </main>

      {showFooter && (
        <footer className="fixed bottom-0 left-0 right-0 bg-card border-t border-primary z-40 md:relative md:fixed md:bottom-auto md:top-auto">
          <div className="max-w-4xl mx-auto">
            <nav className="flex items-center justify-around h-16 md:h-14" role="navigation" aria-label={t('menu')}>
              <Link
                to="/"
                className={cn(
                  'flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all duration-200',
                  location.pathname === '/'
                    ? 'text-primary-600 dark:text-primary-400'
                    : 'text-secondary hover:text-primary dark:hover:text-primary-400'
                )}
                aria-current={location.pathname === '/' ? 'page' : undefined}
              >
                <Home className="w-6 h-6" />
                <span className="text-xs font-medium">{t('home')}</span>
              </Link>

              <Link
                to="/menu"
                className={cn(
                  'flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all duration-200',
                  location.pathname === '/menu'
                    ? 'text-primary-600 dark:text-primary-400'
                    : 'text-secondary hover:text-primary dark:hover:text-primary-400'
                )}
                aria-current={location.pathname === '/menu' ? 'page' : undefined}
              >
                <Utensils className="w-6 h-6" />
                <span className="text-xs font-medium">{t('menu')}</span>
              </Link>

              <Link
                to="/cart"
                className={cn(
                  'relative flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all duration-200',
                  location.pathname === '/cart'
                    ? 'text-primary-600 dark:text-primary-400'
                    : 'text-secondary hover:text-primary dark:hover:text-primary-400'
                )}
                aria-current={location.pathname === '/cart' ? 'page' : undefined}
              >
                <ShoppingCart className="w-6 h-6" />
                <span className="text-xs font-medium">{t('cart')}</span>
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-primary-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {cartCount > 9 ? '9+' : cartCount}
                  </span>
                )}
              </Link>
            </nav>
          </div>
        </footer>
      )}
    </div>
  );
}