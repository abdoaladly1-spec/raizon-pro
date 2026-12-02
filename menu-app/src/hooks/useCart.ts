import { useState, useEffect, useCallback } from 'react';
import { CartItem, MenuItem } from '../lib/types';
import { getCart, addToCart as addToCartUtil, updateCartItem as updateCartItemUtil, removeFromCart as removeFromCartUtil, clearCart as clearCartUtil, getCartCount, getCartTotal } from '../lib/cookies';

export function useCart() {
  const [cart, setCartState] = useState<CartItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const initialCart = getCart();
    setCartState(initialCart);
    setIsLoaded(true);
  }, []);

  const refreshCart = useCallback(() => {
    setCartState(getCart());
  }, []);

  const addToCart = useCallback((item: MenuItem, quantity: number = 1, notes?: string) => {
    const newCart = addToCartUtil({ item, quantity, notes });
    setCartState(newCart);
    return newCart;
  }, []);

  const updateQuantity = useCallback((itemId: string, quantity: number, notes?: string) => {
    const newCart = updateCartItemUtil(itemId, quantity, notes);
    setCartState(newCart);
    return newCart;
  }, []);

  const removeItem = useCallback((itemId: string, notes?: string) => {
    const newCart = removeFromCartUtil(itemId, notes);
    setCartState(newCart);
    return newCart;
  }, []);

  const clearCart = useCallback(() => {
    clearCartUtil();
    setCartState([]);
  }, []);

  const cartCount = getCartCount();
  const cartTotal = getCartTotal();

  const isInCart = useCallback((itemId: string, notes?: string) => {
    return cart.some(c => c.item.id === itemId && c.notes === notes);
  }, [cart]);

  const getItemQuantity = useCallback((itemId: string, notes?: string) => {
    const item = cart.find(c => c.item.id === itemId && c.notes === notes);
    return item?.quantity || 0;
  }, [cart]);

  return {
    cart,
    cartCount,
    cartTotal,
    isLoaded,
    refreshCart,
    addToCart,
    updateQuantity,
    removeItem,
    clearCart,
    isInCart,
    getItemQuantity,
  };
}