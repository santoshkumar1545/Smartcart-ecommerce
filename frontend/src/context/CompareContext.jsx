import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAccessibility } from './AccessibilityContext';

const CompareContext = createContext(null);
const STORAGE_KEY = 'smartcart_compare_ids';
const MAX_COMPARE = 4;

export function CompareProvider({ children }) {
  const { speak } = useAccessibility();
  const [compareIds, setCompareIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(saved) ? saved.slice(0, MAX_COMPARE) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(compareIds));
  }, [compareIds]);

  const addToCompare = useCallback(
    (productId, productName = 'Product') => {
      setCompareIds((prev) => {
        if (prev.includes(productId)) {
          toast('Already in comparison list');
          return prev;
        }
        if (prev.length >= MAX_COMPARE) {
          toast.error(`You can compare up to ${MAX_COMPARE} products at once.`);
          speak(`Comparison list full. Maximum ${MAX_COMPARE} products allowed.`);
          return prev;
        }
        const next = [...prev, productId];
        toast.success(`Added ${productName} to compare (${next.length}/${MAX_COMPARE})`);
        speak(`Added ${productName} to compare. ${next.length} products selected.`);
        return next;
      });
    },
    [speak]
  );

  const addManyToCompare = useCallback(
    (ids) => {
      setCompareIds((prev) => {
        const merged = [...prev];
        for (const id of ids) {
          if (!merged.includes(id) && merged.length < MAX_COMPARE) {
            merged.push(id);
          }
        }
        toast.success(`Loaded ${merged.length} products into comparison`);
        speak(`Loaded ${merged.length} products for comparison.`);
        return merged;
      });
    },
    [speak]
  );

  const removeFromCompare = useCallback(
    (productId) => {
      setCompareIds((prev) => prev.filter((id) => id !== productId));
      speak('Removed product from comparison.');
    },
    [speak]
  );

  const toggleCompare = useCallback(
    (productId, productName = 'Product') => {
      if (compareIds.includes(productId)) {
        removeFromCompare(productId);
        toast.success('Removed from compare');
        return false;
      }
      addToCompare(productId, productName);
      return true;
    },
    [compareIds, addToCompare, removeFromCompare]
  );

  const clearCompare = useCallback(() => {
    setCompareIds([]);
    speak('Comparison list cleared.');
  }, [speak]);

  return (
    <CompareContext.Provider
      value={{
        compareIds,
        maxCompare: MAX_COMPARE,
        addToCompare,
        addManyToCompare,
        removeFromCompare,
        toggleCompare,
        clearCompare,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare() {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used inside CompareProvider');
  return ctx;
}
