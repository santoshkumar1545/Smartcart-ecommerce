import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Mic, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAccessibility } from '../context/AccessibilityContext';
import { formatINR, resolveImageUrl } from '../utils/format';
import VisualSearchModal from './VisualSearchModal';
import VoiceSearchModal from './VoiceSearchModal';

export default function SearchBar({
  placeholder = 'Search Sony headphones, linen shirts, coffee gear...',
  variant = 'light',
  className = '',
  listenShortcut = false,
  onNavigate,
}) {
  const navigate = useNavigate();
  const { voiceSearchTrigger, speak } = useAccessibility();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [visualOpen, setVisualOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (listenShortcut && voiceSearchTrigger > 0) {
      setVoiceOpen(true);
    }
  }, [listenShortcut, voiceSearchTrigger]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/products/suggestions', {
          params: { q: trimmed, limit: 6 },
        });
        setSuggestions(data);
        setShowSuggestions(true);
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setShowSuggestions(false);
    const trimmed = query.trim();
    navigate(trimmed ? `/catalog?search=${encodeURIComponent(trimmed)}` : '/catalog');
    if (onNavigate) onNavigate();
  };

  const isHero = variant === 'hero';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form
        onSubmit={handleSubmit}
        className={
          isHero
            ? 'flex items-center gap-1 rounded-full border border-white/25 bg-white py-1.5 pl-4 pr-1.5 shadow-lg transition focus-within:ring-2 focus-within:ring-brand-400'
            : 'flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50/80 py-1 pl-3.5 pr-1.5 transition focus-within:border-brand-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/20'
        }
      >
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          type="text"
          value={query}
          onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label="Search products"
          className="min-w-0 flex-1 border-0 bg-transparent py-1.5 text-sm text-ink placeholder:text-slate-400 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSuggestions([]);
              setShowSuggestions(false);
              speak('Search cleared');
            }}
            aria-label="Clear search"
            className="shrink-0 rounded-full p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setVoiceOpen(true)}
          title="Audio & voice search (Alt+M)"
          aria-label="Search by voice or audio"
          className="shrink-0 rounded-full p-1.5 text-slate-500 transition hover:bg-brand-50 hover:text-brand-700"
        >
          <Mic className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setVisualOpen(true)}
          title="Search by camera or photo"
          aria-label="Search by camera or photo"
          className="shrink-0 rounded-full p-1.5 text-slate-500 transition hover:bg-brand-50 hover:text-brand-700"
        >
          <Camera className="h-4 w-4" />
        </button>
        <button
          type="submit"
          className={
            isHero
              ? 'shrink-0 rounded-full bg-brand-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-700'
              : 'shrink-0 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-900'
          }
        >
          Search
        </button>
      </form>

      <AnimatePresence>
        {showSuggestions && suggestions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white text-ink shadow-elevated"
          >
            <div className="border-b border-slate-100 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Suggested Products
            </div>
            <div className="divide-y divide-slate-100">
              {suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setShowSuggestions(false);
                    navigate(`/products/${item.id}`);
                    if (onNavigate) onNavigate();
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50"
                >
                  <img
                    src={resolveImageUrl(item.primary_image)}
                    alt={item.name}
                    className="h-10 w-10 rounded-lg object-cover bg-slate-100"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {item.brand} · {item.category_name}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-brand-700">
                    {formatINR(item.effective_price)}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <VisualSearchModal open={visualOpen} onClose={() => setVisualOpen(false)} />
      <VoiceSearchModal open={voiceOpen} onClose={() => setVoiceOpen(false)} />
    </div>
  );
}
