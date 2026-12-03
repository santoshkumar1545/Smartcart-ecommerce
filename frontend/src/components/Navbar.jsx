import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Heart,
  LogOut,
  Menu,
  Moon,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sun,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAccessibility } from '../context/AccessibilityContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { useTheme } from '../context/ThemeContext';
import SearchBar from './SearchBar';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { cart, wishlistIds } = useCart();
  const { compareIds } = useCompare();
  const { voiceEnabled, toggleVoiceAssist, speak } = useAccessibility();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logout();
    navigate('/auth');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-surface/90 backdrop-blur-md">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-brand-900 focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link
          to="/"
          aria-label="SmartCart Home Dashboard"
          className="flex items-center gap-2.5 shrink-0 group"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-900 text-white shadow-sm transition-transform group-hover:scale-105">
            <Sparkles className="h-5 w-5 text-brand-100" />
          </div>
          <div>
            <span className="font-display text-xl font-bold tracking-tight text-ink">
              SmartCart
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-brand-600">
              Curated Commerce
            </span>
          </div>
        </Link>

        {/* Desktop Search bar with live suggestions */}
        <SearchBar listenShortcut className="hidden max-w-lg flex-1 md:block" />

        {/* Navigation Actions */}
        <nav aria-label="Main navigation" className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              toggleTheme();
              speak(isDark ? 'Switched to light theme.' : 'Switched to dark theme.');
            }}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light mode' : 'Dark mode'}
            className="inline-flex items-center justify-center rounded-full border border-slate-200 bg-white p-2 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={toggleVoiceAssist}
            aria-pressed={voiceEnabled}
            aria-label={voiceEnabled ? 'Voice navigation guide on. Click to mute' : 'Voice navigation guide muted. Click to enable'}
            title="Toggle speech while navigating (Alt+V)"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              voiceEnabled
                ? 'border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden xl:inline">{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
          </button>

          <Link
            to="/catalog"
            className="hidden rounded-full px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 lg:inline-flex"
          >
            Explore Catalog
          </Link>
          <Link
            to="/smart-bundle"
            aria-label="Smart Kit bundle builder"
            className="hidden rounded-full bg-brand-50 px-3.5 py-2 text-sm font-semibold text-brand-800 transition hover:bg-brand-100 xl:inline-flex"
          >
            Smart Kit
          </Link>

          <Link
            to="/compare"
            aria-label={`Compare products, ${compareIds.length} selected`}
            title="Compare products (Search or Photo)"
            className="relative rounded-full p-2.5 text-slate-700 transition hover:bg-slate-100"
          >
            <Scale className="h-5 w-5" />
            {compareIds.length > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
                {compareIds.length}
              </span>
            )}
          </Link>

          {isAuthenticated && (
            <Link
              to="/account/wishlist"
              aria-label={`Saved wishlist, ${wishlistIds.size} items`}
              className="relative rounded-full p-2.5 text-slate-700 transition hover:bg-slate-100"
              title="Wishlist"
            >
              <Heart className="h-5 w-5" />
              {wishlistIds.size > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                  {wishlistIds.size}
                </span>
              )}
            </Link>
          )}

          <Link
            to="/cart"
            aria-label={`Shopping cart, ${cart.item_count} items`}
            className="relative flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-ink transition hover:border-brand-600 hover:text-brand-700"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Cart</span>
            {cart.item_count > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-bold text-white">
                {cart.item_count}
              </span>
            )}
          </Link>

          {isAuthenticated ? (
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-full bg-slate-100 py-1.5 pl-2 pr-3 text-sm font-medium text-ink transition hover:bg-slate-200/80"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-900 text-xs font-bold text-white">
                  {user?.name?.[0]?.toUpperCase() || 'U'}
                </div>
                <span className="hidden max-w-[100px] truncate sm:inline">
                  {user?.name?.split(' ')[0]}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 shadow-elevated"
                  >
                    <div className="border-b border-slate-100 px-4 py-2.5">
                      <p className="truncate text-sm font-semibold text-ink">{user?.name}</p>
                      <p className="truncate text-xs text-slate-500">{user?.email}</p>
                    </div>
                    <Link
                      to="/account/profile"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <User className="h-4 w-4 text-slate-400" />
                      My Account & Profile
                    </Link>
                    <Link
                      to="/account/orders"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <ShoppingBag className="h-4 w-4 text-slate-400" />
                      My Orders & Tracking
                    </Link>
                    <Link
                      to="/account/wishlist"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Heart className="h-4 w-4 text-slate-400" />
                      Saved Wishlist
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Admin Console
                      </Link>
                    )}
                    <div className="mt-1 border-t border-slate-100 pt-1">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut className="h-4 w-4" />
                        Sign Out
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Link
              to="/auth"
              className="shrink-0 whitespace-nowrap rounded-full bg-brand-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="rounded-full p-2 text-slate-700 hover:bg-slate-100 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </nav>
      </div>

      {/* Always-visible Mobile Search Bar */}
      <div className="border-t border-slate-100 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900 md:hidden">
        <SearchBar placeholder="Search products & brands..." />
      </div>

      {/* Mobile Links */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <div className="flex flex-wrap gap-2 text-sm">
            <Link
              to="/catalog"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg bg-slate-100 px-3 py-1.5 font-medium"
            >
              Explore Catalog
            </Link>
            <Link
              to="/admin/login"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg bg-slate-100 px-3 py-1.5 font-medium"
            >
              Admin Login
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
