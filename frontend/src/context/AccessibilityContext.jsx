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
  const lastHoveredElRef = useRef(null);
  const hoverTimerRef = useRef(null);
  const isFirstMount = useRef(true);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      const onVoices = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
      return () => window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
    }
    return undefined;
  }, []);

  const stopSpeaking = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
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
      if (lastSpokenRef.current.text === text && now - lastSpokenRef.current.at < 550) {
        return;
      }
      lastSpokenRef.current = { text, at: now };

      try {
        if (interrupt) {
          window.speechSynthesis.cancel();
        }
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.volume = 1.0;
        utterance.rate = 1.0;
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

  // Shared accessible element describer + focus & cursor-hover speech narration
  useEffect(() => {
    if (!voiceEnabled) return undefined;

    const describeInteractiveElement = (el) => {
      if (!el || !(el instanceof HTMLElement)) return '';
      if (el.dataset.noSpeak === 'true' || el.closest('[data-no-speak="true"]')) return '';

      const tag = el.tagName.toLowerCase();
      let label =
        el.getAttribute('data-voice-label') ||
        el.getAttribute('aria-label') ||
        el.getAttribute('title');

      if (!label && (tag === 'input' || tag === 'textarea')) {
        label = el.getAttribute('placeholder') || el.getAttribute('name') || '';
      }
      if (!label && tag === 'select') {
        const selected = el.options?.[el.selectedIndex]?.text || '';
        label = selected ? `Option ${selected}` : '';
      }
      if (!label) {
        label = el.innerText?.replace(/\s+/g, ' ').trim() || '';
      }
      if (!label) return '';

      const truncated = label.length > 130 ? label.slice(0, 130) : label;
      const roleWord =
        tag === 'a'
          ? 'link'
          : tag === 'button' || el.getAttribute('role') === 'button'
          ? 'button'
          : tag === 'select'
          ? 'dropdown'
          : tag === 'input' || tag === 'textarea'
          ? 'input field'
          : 'option';
      return `${truncated}, ${roleWord}`;
    };

    const INTERACTIVE_SELECTOR =
      'button, a, input, select, textarea, [role="button"], [role="tab"], [data-voice-label]';

    const handleFocusIn = (e) => {
      const target = e.target instanceof HTMLElement ? e.target.closest(INTERACTIVE_SELECTOR) : null;
      const phrase = describeInteractiveElement(target);
      if (phrase) {
        speak(phrase, { interrupt: true });
      }
    };

    const handleMouseOver = (e) => {
      const target =
        e.target instanceof HTMLElement ? e.target.closest(INTERACTIVE_SELECTOR) : null;

      if (!target) {
        lastHoveredElRef.current = null;
        if (hoverTimerRef.current) {
          clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = null;
        }
        return;
      }

      if (lastHoveredElRef.current === target) return;
      lastHoveredElRef.current = target;

      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
      }

      hoverTimerRef.current = setTimeout(() => {
        const phrase = describeInteractiveElement(target);
        if (phrase) {
          speak(phrase, { interrupt: true });
        }
      }, 130);
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('mouseover', handleMouseOver);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('mouseover', handleMouseOver);
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
    };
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
