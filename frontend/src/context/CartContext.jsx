import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { useAccessibility } from './AccessibilityContext';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);

const EMPTY_CART = {
  items: [],
  item_count: 0,
  coupon_code: null,
  coupon_description: null,
  subtotal: 0,
  discount_amount: 0,
  tax_amount: 0,
  delivery_charge: 0,
  total_amount: 0,
  free_shipping_threshold: 999,
};

export function CartProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const { speak } = useAccessibility();
  const [cart, setCart] = useState(EMPTY_CART);
  const [wishlistIds, setWishlistIds] = useState(new Set());
  const [loading, setLoading] = useState(false);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      setCart(EMPTY_CART);
      setWishlistIds(new Set());
      return;
    }
    setLoading(true);
    try {
      const [cartRes, wishRes] = await Promise.all([api.get('/cart'), api.get('/wishlist')]);
      setCart(cartRes.data);
      setWishlistIds(new Set(wishRes.data.map((w) => w.product_id)));
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const addToCart = async (productId, quantity = 1) => {
    const { data } = await api.post('/cart/items', { product_id: productId, quantity });
    setCart(data);
    toast.success('Added to your SmartCart');
    speak(`Added to cart. Your cart now has ${data.item_count} item${data.item_count === 1 ? '' : 's'}.`);
    return data;
  };

  const updateCartItem = async (itemId, quantity) => {
    const { data } = await api.put(`/cart/items/${itemId}`, { quantity });
    setCart(data);
    speak(`Cart updated. Total payable is ${Math.round(data.total_amount)} rupees.`);
    return data;
  };

  const removeCartItem = async (itemId) => {
    const { data } = await api.delete(`/cart/items/${itemId}`);
    setCart(data);
    toast.success('Removed from cart');
    speak('Item removed from cart.');
    return data;
  };

  const applyCoupon = async (code) => {
    const { data } = await api.post('/cart/apply-coupon', { code });
    setCart(data);
    toast.success(`Coupon ${data.coupon_code} applied`);
    speak(`Coupon ${data.coupon_code} applied. New total is ${Math.round(data.total_amount)} rupees.`);
    return data;
  };

  const removeCoupon = async () => {
    const { data } = await api.delete('/cart/coupon');
    setCart(data);
    toast.success('Coupon removed');
    speak('Coupon removed.');
    return data;
  };

  const toggleWishlist = async (productId) => {
    if (wishlistIds.has(productId)) {
      await api.delete(`/wishlist/${productId}`);
      setWishlistIds((prev) => {
        const next = new Set(prev);
        next.delete(productId);
        return next;
      });
      toast.success('Removed from wishlist');
      speak('Removed from wishlist.');
      return false;
    } else {
      await api.post(`/wishlist/${productId}`);
      setWishlistIds((prev) => new Set(prev).add(productId));
      toast.success('Saved to wishlist');
      speak('Saved to wishlist.');
      return true;
    }
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        wishlistIds,
        loading,
        refreshCart,
        addToCart,
        updateCartItem,
        removeCartItem,
        applyCoupon,
        removeCoupon,
        toggleWishlist,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
