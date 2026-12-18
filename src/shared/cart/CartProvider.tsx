"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import type { ReactNode } from "react";
import {
  addCartEntry,
  clearCartEntries,
  countCartItems,
  removeCartEntry,
  setCartEntryQuantity,
  type CartAddInput,
  type CartEntry,
  type CartState,
  type CartUpdate,
} from "./cart-model";
import {
  CART_STORAGE_KEY,
  getBrowserCartStorage,
  parseCartStorageValue,
  readCart,
  writeCart,
} from "./cart-storage";
import styles from "./cart.module.css";

type PersistenceStatus = "pending" | "saved" | "unavailable";

type State = {
  entries: CartEntry[];
  announcement: string;
  recoveredFromCorrupt: boolean;
  lastClearedSnapshot: CartEntry[] | null;
  hydrated: boolean;
  persistence: PersistenceStatus;
};

type Action =
  | { type: "hydrate"; entries: CartEntry[]; recoveredFromCorrupt: boolean; persistence: PersistenceStatus }
  | { type: "restore"; entries: CartEntry[]; recoveredFromCorrupt: boolean }
  | { type: "persistence_unavailable" }
  | { type: "add"; item: CartAddInput }
  | { type: "quantity"; productId: string; variantId: string; quantity: number; maxQuantity?: number; label?: string }
  | { type: "remove"; productId: string; variantId: string; label?: string }
  | { type: "clear" }
  | { type: "undo_clear" }
  | { type: "dismiss_recovery" };

function reducer(state: State, action: Action): State {
  if (action.type === "hydrate") {
    return {
      ...state,
      entries: action.entries,
      announcement: action.recoveredFromCorrupt
        ? "Se recuperó tu carrito descartando datos inválidos."
        : "",
      recoveredFromCorrupt: action.recoveredFromCorrupt,
      lastClearedSnapshot: null,
      hydrated: true,
      persistence: action.persistence,
    };
  }

  if (action.type === "restore") {
    return {
      ...state,
      entries: action.entries,
      announcement: action.recoveredFromCorrupt
        ? "Se recuperó tu carrito descartando datos inválidos."
        : "",
      recoveredFromCorrupt: action.recoveredFromCorrupt,
      lastClearedSnapshot: null,
    };
  }

  if (action.type === "persistence_unavailable") {
    return state.persistence === "unavailable" ? state : { ...state, persistence: "unavailable" };
  }

  if (action.type === "dismiss_recovery") {
    return { ...state, recoveredFromCorrupt: false };
  }

  if (action.type === "undo_clear") {
    if (!state.lastClearedSnapshot || state.lastClearedSnapshot.length === 0) return state;
    return {
      ...state,
      entries: state.lastClearedSnapshot,
      announcement: "Se restauraron los productos en el carrito.",
      lastClearedSnapshot: null,
    };
  }

  if (action.type === "clear") {
    const update = clearCartEntries(state.entries);
    if (!update.changed) return state;
    return {
      ...state,
      entries: update.entries,
      announcement: update.message,
      lastClearedSnapshot: [...state.entries],
    };
  }

  const update =
    action.type === "add"
      ? addCartEntry(state.entries, action.item)
      : action.type === "quantity"
        ? setCartEntryQuantity(
            state.entries,
            action.productId,
            action.variantId,
            action.quantity,
            action.maxQuantity,
            action.label,
          )
        : removeCartEntry(state.entries, action.productId, action.variantId, action.label);

  return {
    ...state,
    entries: update.entries,
    announcement: update.message,
    lastClearedSnapshot: update.changed ? null : state.lastClearedSnapshot,
  };
}

export type CartContextValue = {
  entries: CartState;
  lineCount: number;
  itemCount: number;
  hydrated: boolean;
  persistence: PersistenceStatus;
  recoveredFromCorrupt: boolean;
  canUndoEmpty: boolean;
  announcement: string;
  addItem: (item: CartAddInput) => CartUpdate;
  setQuantity: (
    productId: string,
    variantId: string,
    quantity: number,
    maxQuantity?: number,
    label?: string,
  ) => void;
  removeItem: (productId: string, variantId: string, label?: string) => void;
  emptyCart: () => void;
  undoEmptyCart: () => void;
  dismissRecoveryNotice: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, {
    entries: [],
    announcement: "",
    recoveredFromCorrupt: false,
    lastClearedSnapshot: null,
    hydrated: false,
    persistence: "pending",
  });
  const entriesRef = useRef<CartEntry[]>(state.entries);

  useEffect(() => {
    entriesRef.current = state.entries;
  }, [state.entries]);

  useEffect(() => {
    const storage = getBrowserCartStorage();
    if (!storage) {
      dispatch({
        type: "hydrate",
        entries: [],
        recoveredFromCorrupt: false,
        persistence: "unavailable",
      });
      return;
    }

    const readResult = readCart(storage);
    const canWrite = readResult.storageAvailable && writeCart(storage, readResult.entries);
    entriesRef.current = readResult.entries;
    dispatch({
      type: "hydrate",
      entries: readResult.entries,
      recoveredFromCorrupt: readResult.recoveredFromCorrupt,
      persistence: canWrite ? "saved" : "unavailable",
    });
  }, []);

  useEffect(() => {
    if (!state.hydrated) return;
    const storage = getBrowserCartStorage();
    if (!storage || !writeCart(storage, state.entries)) {
      dispatch({ type: "persistence_unavailable" });
    }
  }, [state.hydrated, state.entries]);

  useEffect(() => {
    if (!state.hydrated) return;
    const syncFromOtherTab = (event: StorageEvent) => {
      if (event.key !== null && event.key !== CART_STORAGE_KEY) return;
      const parsed = parseCartStorageValue(event.key === null ? null : event.newValue);
      entriesRef.current = parsed.entries;
      dispatch({
        type: "restore",
        entries: parsed.entries,
        recoveredFromCorrupt: parsed.recoveredFromCorrupt,
      });
    };
    window.addEventListener("storage", syncFromOtherTab);
    return () => window.removeEventListener("storage", syncFromOtherTab);
  }, [state.hydrated]);

  const addItem = useCallback((item: CartAddInput): CartUpdate => {
    const update = addCartEntry(entriesRef.current, item);
    entriesRef.current = update.entries;
    dispatch({ type: "add", item });
    return update;
  }, []);

  const setQuantity = useCallback(
    (productId: string, variantId: string, quantity: number, maxQuantity?: number, label?: string) => {
      const update = setCartEntryQuantity(entriesRef.current, productId, variantId, quantity, maxQuantity, label);
      entriesRef.current = update.entries;
      dispatch({ type: "quantity", productId, variantId, quantity, maxQuantity, label });
    },
    [],
  );

  const removeItem = useCallback(
    (productId: string, variantId: string, label?: string) => {
      const update = removeCartEntry(entriesRef.current, productId, variantId, label);
      entriesRef.current = update.entries;
      dispatch({ type: "remove", productId, variantId, label });
    },
    [],
  );

  const emptyCart = useCallback(() => {
    entriesRef.current = [];
    dispatch({ type: "clear" });
  }, []);

  const undoEmptyCart = useCallback(() => dispatch({ type: "undo_clear" }), []);
  const dismissRecoveryNotice = useCallback(() => dispatch({ type: "dismiss_recovery" }), []);

  const itemCount = useMemo(() => countCartItems(state.entries), [state.entries]);

  const value = useMemo<CartContextValue>(
    () => ({
      entries: state.entries,
      lineCount: state.entries.length,
      itemCount,
      hydrated: state.hydrated,
      persistence: state.persistence,
      recoveredFromCorrupt: state.recoveredFromCorrupt,
      canUndoEmpty: state.lastClearedSnapshot !== null && state.lastClearedSnapshot.length > 0,
      announcement: state.announcement,
      addItem,
      setQuantity,
      removeItem,
      emptyCart,
      undoEmptyCart,
      dismissRecoveryNotice,
    }),
    [
      state,
      itemCount,
      addItem,
      setQuantity,
      removeItem,
      emptyCart,
      undoEmptyCart,
      dismissRecoveryNotice,
    ],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      <span className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {state.announcement}
      </span>
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart debe usarse dentro de CartProvider.");
  return value;
}
