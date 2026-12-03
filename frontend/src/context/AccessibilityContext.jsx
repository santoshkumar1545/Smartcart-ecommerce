import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../api/client';

const AccessibilityContext = createContext(null);

const STORAGE_KEY = 'smartcart_voice_assist';

function getPageAnnouncement(pathname) {
  if (pathname === '/') {
    return {
      title: 'SmartCart — Personalized Dashboard',
      speech: 'SmartCart Home Dashboard. Press Alt plus M for voice search, or Tab to explore products.',
    };
  }
  if (pathname.startsWith('/catalog')) {
    return {
      title: 'Product Catalog — SmartCart',
      speech: 'Product Catalog page. Browse and filter products.',
    };
  }
  if (pathname === '/smart-bundle') {
    return {
      title: 'SmartBundle Kit Builder — SmartCart',
      speech: 'SmartBundle Kit Builder. Pick a lifestyle goal and budget to generate a custom product kit.',
    };
  }
  if (pathname === '/compare') {
    return {
      title: 'Compare Products — SmartCart',
      speech: 'Product Comparison page. Search products or take a photo to compare features and prices side by side.',
    };
  }
  if (pathname.startsWith('/products/')) {
    return {
      title: 'Product Details — SmartCart',
      speech: 'Product details page. Use Tab to hear price, specifications, and Add to Cart controls.',
    };
  }
  if (pathname === '/cart') {
    return {
      title: 'Shopping Cart — SmartCart',
      speech: 'Shopping Cart page. Review items, apply coupons, or proceed to checkout.',
    };
  }
  if (pathname === '/checkout') {
    return {
      title: 'Checkout — SmartCart',
      speech: 'Checkout page. Confirm delivery address and select payment method.',
    };
  }
  if (pathname.startsWith('/order-success/')) {
    return {
      title: 'Order Confirmed — SmartCart',
      speech: 'Order placed successfully. Download or email your PDF invoice from this page.',
    };
  }
  if (pathname.startsWith('/account')) {
    return {
      title: 'My Account — SmartCart',
      speech: 'My Account dashboard. Manage profile, orders, tracking, wishlist, and settings.',
    };
  }
  if (pathname === '/complete-profile') {
    return {
      title: 'Complete Profile — SmartCart',
      speech: 'Profile completion page. Enter delivery address and shopping preferences.',
    };
  }
  if (pathname === '/auth') {
    return {
      title: 'Sign In or Register — SmartCart',
      speech: 'Authentication page. Sign in, create an account, or continue with Google.',
    };
  }
  if (pathname.startsWith('/admin')) {
    return {
      title: 'Admin Console — SmartCart',
      speech: 'SmartCart Admin portal.',
    };
  }
  return { title: 'SmartCart', speech: 'Navigated to page.' };
}

export function AccessibilityProvider({ children }) {
  const location = useLocation();
  const [voiceEnabled, setVoiceEnabled] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === null ? true : saved === 'true';
  });
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [voiceSearchTrigger, setVoiceSearchTrigger] = useState(0);
  const lastSpokenRef = useRef({ text: '', at: 0 });
  const isFirstMount = useRef(true);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech synthesis cancellation errors
      }
    }
  }, []);

  const speak = useCallback(
    (text, { interrupt = true, force = false } = {}) => {
      if (!text) return;
      setLiveAnnouncement(text);

      if (!voiceEnabled && !force) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

      const now = Date.now();
      if (lastSpokenRef.current.text === text && now - lastSpokenRef.current.at < 700) {
        return;
      }
      lastSpokenRef.current = { text, at: now };

      try {
        if (interrupt) {
          window.speechSynthesis.cancel();
        }
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.02;
        utterance.pitch = 1.0;
        utterance.lang = 'en-IN';
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => v.lang.startsWith('en-IN')) ||
          voices.find((v) => v.lang.startsWith('en'));
        if (preferred) utterance.voice = preferred;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Speech API may block before first user gesture in strict browsers
      }
    },
    [voiceEnabled]
  );

  const toggleVoiceAssist = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, String(next));
      if (localStorage.getItem('smartcart_access_token')) {
        api.put('/users/me', { voice_assist_enabled: next }).catch(() => {});
      }
      if (next) {
        speak('Voice navigation and speech assist enabled.', { force: true });
      } else {
        stopSpeaking();
        setLiveAnnouncement('Voice navigation muted.');
      }
      return next;
    });
  }, [speak, stopSpeaking]);

  const openVoiceSearch = useCallback(() => {
    setVoiceSearchTrigger((n) => n + 1);
  }, []);

  // Announce route navigation changes
  useEffect(() => {
    const info = getPageAnnouncement(location.pathname);
    document.title = info.title;
    if (isFirstMount.current) {
      isFirstMount.current = false;
      setLiveAnnouncement(info.speech);
      return;
    }
    speak(info.speech, { interrupt: true });
  }, [location.pathname, speak]);

  // Announce focused controls for keyboard / blind navigation
  useEffect(() => {
    if (!voiceEnabled) return;

    const handleFocusIn = (e) => {
      const el = e.target;
      if (!el || !(el instanceof HTMLElement)) return;
      const tag = el.tagName.toLowerCase();
      if (!['button', 'a', 'input', 'select', 'textarea'].includes(tag)) return;
      if (el.dataset.noSpeak === 'true') return;

      const label =
        el.getAttribute('aria-label') ||
        el.getAttribute('title') ||
        (tag === 'input' || tag === 'textarea' ? el.getAttribute('placeholder') : '') ||
        el.innerText?.replace(/\s+/g, ' ').trim();

      if (!label) return;
      const truncated = label.length > 110 ? `${label.slice(0, 110)}` : label;
      const roleWord =
        tag === 'a'
          ? 'link'
          : tag === 'button'
          ? 'button'
          : tag === 'select'
          ? 'dropdown'
          : 'input';
      speak(`${truncated}, ${roleWord}`, { interrupt: true });
    };

    document.addEventListener('focusin', handleFocusIn);
    return () => document.removeEventListener('focusin', handleFocusIn);
  }, [voiceEnabled, speak]);

  // Global accessibility keyboard shortcuts: Alt+V (voice toggle), Alt+M (mic search), Alt+S (focus search)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'v') {
        e.preventDefault();
        toggleVoiceAssist();
      } else if (key === 'm') {
        e.preventDefault();
        openVoiceSearch();
      } else if (key === 's') {
        e.preventDefault();
        const searchInput = document.querySelector('input[aria-label="Search products"]');
        if (searchInput instanceof HTMLElement) {
          searchInput.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleVoiceAssist, openVoiceSearch]);

  return (
    <AccessibilityContext.Provider
      value={{
        voiceEnabled,
        setVoiceEnabled,
        toggleVoiceAssist,
        speak,
        stopSpeaking,
        openVoiceSearch,
        voiceSearchTrigger,
      }}
    >
      {children}
      {/* Screen reader live region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) throw new Error('useAccessibility must be used inside AccessibilityProvider');
  return ctx;
}
