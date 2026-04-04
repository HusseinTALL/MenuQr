/**
 * Composable for Table Session (Shared Cart / Group Ordering)
 * Manages WebSocket connection and session state
 */

import { computed, onUnmounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { io, Socket } from 'socket.io-client';
import { useTableSessionStore } from '@/stores/tableSessionStore';
import { useCartStore } from '@/stores/cartStore';
import type { Dish } from '@/types/menu';
import type { SelectedOption } from '@/types/cart';
import type {
  ParticipantJoinedEvent,
  ParticipantLeftEvent,
  CartItemAddedEvent,
  CartItemUpdatedEvent,
  CartItemRemovedEvent,
  CartSyncEvent,
  SessionStatusChangedEvent,
  ParticipantReadyEvent,
  QuickMessageEvent,
  QuickMessageType,
} from '@/types/tableSession';

// Get API URL for WebSocket connection
const getSocketUrl = (): string => {
  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl) {
    // Extract base URL (remove /api/v1 suffix)
    return apiUrl.replace(/\/api\/v1\/?$/, '');
  }
  // Default to same origin
  return window.location.origin;
};

export function useTableSession() {
  const sessionStore = useTableSessionStore();
  const cartStore = useCartStore();
  const route = useRoute();

  // Socket instance
  const socket = ref<Socket | null>(null);

  // ========================================
  // Computed Properties
  // ========================================

  /**
   * Is this a table context (accessed via QR code scan)?
   */
  const isTableContext = computed(() => {
    return !!route.params.tableNumber;
  });

  /**
   * Should use shared mode for cart operations?
   */
  const shouldUseSharedMode = computed(() => {
    return isTableContext.value && sessionStore.isSharedMode;
  });

  /**
   * Current participant's items
   */
  const myItems = computed(() => sessionStore.myItems);

  /**
   * Other participants' items
   */
  const othersItems = computed(() => sessionStore.othersItems);

  /**
   * Number of connected participants
   */
  const participantCount = computed(() => sessionStore.participantCount);

  /**
   * Total cart value
   */
  const cartSubtotal = computed(() => sessionStore.cartSubtotal);

  /**
   * Is session active?
   */
  const isSessionActive = computed(() => sessionStore.isSessionActive);

  /**
   * Is cart locked?
   */
  const isCartLocked = computed(() => sessionStore.isCartLocked);

  // ========================================
  // Socket Connection
  // ========================================

  /**
   * Connect to WebSocket and join table room
   */
  const connectSocket = () => {
    if (socket.value?.connected) {
      return;
    }

    const socketUrl = getSocketUrl();

    socket.value = io(socketUrl, {
      transports: ['websocket', 'polling'],
      path: '/socket.io',
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socket.value.on('connect', () => {
      // Join table room
      if (sessionStore.restaurantId && sessionStore.tableNumber && sessionStore.participantId) {
        socket.value?.emit('join:table', {
          restaurantId: sessionStore.restaurantId,
          tableNumber: sessionStore.tableNumber,
          participantId: sessionStore.participantId,
        });
      }
      sessionStore.setConnected(true);
    });

    socket.value.on('disconnect', () => {
      sessionStore.setConnected(false);
    });

    // Register event handlers
    socket.value.on('session:participant:joined', (data: ParticipantJoinedEvent) => {
      sessionStore.handleParticipantJoined(data);
    });

    socket.value.on('session:participant:left', (data: ParticipantLeftEvent) => {
      sessionStore.handleParticipantLeft(data);
    });

    socket.value.on('cart:item:added', (data: CartItemAddedEvent) => {
      sessionStore.handleCartItemAdded(data);
    });

    socket.value.on('cart:item:updated', (data: CartItemUpdatedEvent) => {
      sessionStore.handleCartItemUpdated(data);
    });

    socket.value.on('cart:item:removed', (data: CartItemRemovedEvent) => {
      sessionStore.handleCartItemRemoved(data);
    });

    socket.value.on('cart:sync', (data: CartSyncEvent) => {
      sessionStore.handleCartSync(data);
    });

    socket.value.on('session:status:changed', (data: SessionStatusChangedEvent) => {
      sessionStore.handleStatusChanged(data);
    });

    socket.value.on('session:participant:ready', (data: ParticipantReadyEvent) => {
      sessionStore.handleParticipantReady(data);
    });

    socket.value.on('session:quick:message', (data: QuickMessageEvent) => {
      sessionStore.handleQuickMessage(data);
    });
  };

  /**
   * Disconnect from WebSocket
   */
  const disconnect = () => {
    if (socket.value) {
      // Leave table room before disconnecting
      if (sessionStore.restaurantId && sessionStore.tableNumber) {
        socket.value.emit('leave:table', {
          restaurantId: sessionStore.restaurantId,
          tableNumber: sessionStore.tableNumber,
        });
      }

      socket.value.disconnect();
      socket.value = null;
    }
  };

  // ========================================
  // Session Actions
  // ========================================

  /**
   * Initialize table session when QR code is scanned
   */
  const initializeSession = async (restaurantId: string, tableNumber: string): Promise<boolean> => {
    try {
      // Join or create session via API
      await sessionStore.joinSession(restaurantId, tableNumber);

      // Connect to WebSocket for real-time updates
      connectSocket();

      return true;
    } catch (error) {
      console.error('Failed to initialize table session:', error);
      return false;
    }
  };

  /**
   * Add item to cart (routes to shared or local based on mode)
   */
  const addItem = async (
    dish: Dish,
    quantity: number,
    selectedOptions: SelectedOption[],
    notes?: string
  ): Promise<void> => {
    if (shouldUseSharedMode.value) {
      // Use shared cart
      await sessionStore.addItem(dish, quantity, selectedOptions, notes);
    } else {
      // Use local cart
      cartStore.addItem(dish, quantity, selectedOptions, notes);
    }
  };

  /**
   * Update item quantity
   */
  const updateItemQuantity = async (itemId: string, quantity: number): Promise<void> => {
    if (shouldUseSharedMode.value) {
      await sessionStore.updateItem(itemId, quantity);
    } else {
      cartStore.updateQuantity(itemId, quantity);
    }
  };

  /**
   * Remove item from cart
   */
  const removeItem = async (itemId: string): Promise<void> => {
    if (shouldUseSharedMode.value) {
      await sessionStore.removeItem(itemId);
    } else {
      cartStore.removeItem(itemId);
    }
  };

  /**
   * Leave session and switch to local cart mode
   */
  const leaveAndGoLocal = async (): Promise<void> => {
    await sessionStore.leaveSession();
    disconnect();
  };

  /**
   * Lock the cart (host only)
   */
  const lockCart = async (): Promise<void> => {
    await sessionStore.updateStatus('locked');
  };

  /**
   * Unlock the cart (host only)
   */
  const unlockCart = async (): Promise<void> => {
    await sessionStore.updateStatus('ordering');
  };

  /**
   * Toggle ready status
   */
  const toggleReady = async (): Promise<void> => {
    await sessionStore.toggleReady();
  };

  /**
   * Send quick message
   */
  const sendQuickMessage = async (messageType: QuickMessageType, customText?: string): Promise<void> => {
    await sessionStore.sendQuickMessage(messageType, customText);
  };

  // ========================================
  // Lifecycle
  // ========================================

  // Cleanup on unmount
  onUnmounted(() => {
    disconnect();
  });

  // ========================================
  // Return
  // ========================================

  return {
    // Store
    sessionStore,

    // Computed
    isTableContext,
    shouldUseSharedMode,
    myItems,
    othersItems,
    participantCount,
    cartSubtotal,
    isSessionActive,
    isCartLocked,

    // Actions
    initializeSession,
    addItem,
    updateItemQuantity,
    removeItem,
    leaveAndGoLocal,
    lockCart,
    unlockCart,
    toggleReady,
    sendQuickMessage,
    disconnect,
  };
}
