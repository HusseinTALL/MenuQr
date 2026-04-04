/**
 * Table Session Store for Shared Cart / Group Ordering
 */

import { defineStore } from 'pinia';
import type {
  TableSession,
  TableSessionStatus,
  Participant,
  SharedCartItem,
  JoinSessionResponse,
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
import type { SelectedOption } from '@/types/cart';
import type { Dish } from '@/types/menu';
import { api } from '@/services/api';

// ============================================
// State Interface
// ============================================

interface ActivityIndicator {
  participantId: string;
  action: 'browsing' | 'adding' | 'typing';
  dishName?: string;
  timestamp: number;
}

interface TableSessionState {
  // Session data
  sessionCode: string | null;
  sessionId: string | null;
  restaurantId: string | null;
  tableNumber: string | null;
  status: TableSessionStatus | null;

  // Current participant
  participantId: string | null;
  displayName: string | null;
  color: string | null;
  isHost: boolean;

  // Other participants
  participants: Participant[];

  // Shared cart
  sharedCart: SharedCartItem[];
  cartSubtotal: number;
  orderNotes: string;

  // UI state
  isJoining: boolean;
  isConnected: boolean;
  error: string | null;

  // Mode flag
  isSharedMode: boolean;

  // Quick messages
  quickMessages: QuickMessageEvent[];

  // UX: Sound & Activity
  soundEnabled: boolean;
  activityIndicators: ActivityIndicator[];
  lastReconnectAttempt: number | null;
  reconnectAttempts: number;
}

interface QuickMessageData {
  messageId: string;
  participantId: string;
  messageType: QuickMessageType;
  customText?: string;
  sentBy: { participantId: string; displayName: string; color: string };
  sentAt: string;
}

// ============================================
// Helper: Get or create participant ID
// ============================================

const getOrCreateParticipantId = (): string => {
  let id = sessionStorage.getItem('menuqr_participant_id');
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('menuqr_participant_id', id);
  }
  return id;
};

// ============================================
// Store Definition
// ============================================

export const useTableSessionStore = defineStore('tableSession', {
  state: (): TableSessionState => ({
    sessionCode: null,
    sessionId: null,
    restaurantId: null,
    tableNumber: null,
    status: null,

    participantId: null,
    displayName: null,
    color: null,
    isHost: false,

    participants: [],
    sharedCart: [],
    cartSubtotal: 0,
    orderNotes: '',

    isJoining: false,
    isConnected: false,
    error: null,

    isSharedMode: false,

    quickMessages: [],

    // UX: Sound & Activity
    soundEnabled: true,
    activityIndicators: [],
    lastReconnectAttempt: null,
    reconnectAttempts: 0,
  }),

  getters: {
    /**
     * Get items added by current participant
     */
    myItems: (state): SharedCartItem[] => {
      return state.sharedCart.filter((item) => item.participantId === state.participantId);
    },

    /**
     * Get items added by other participants
     */
    othersItems: (state): SharedCartItem[] => {
      return state.sharedCart.filter((item) => item.participantId !== state.participantId);
    },

    /**
     * Group items by participant
     */
    itemsByParticipant: (state): Record<string, SharedCartItem[]> => {
      const grouped: Record<string, SharedCartItem[]> = {};
      for (const item of state.sharedCart) {
        if (!grouped[item.participantId]) {
          grouped[item.participantId] = [];
        }
        grouped[item.participantId].push(item);
      }
      return grouped;
    },

    /**
     * Get count of connected participants
     */
    participantCount: (state): number => {
      return state.participants.filter((p) => p.isConnected).length;
    },

    /**
     * Get total item count in cart
     */
    totalItemCount: (state): number => {
      return state.sharedCart.reduce((sum, item) => sum + item.quantity, 0);
    },

    /**
     * Get participant by ID
     */
    getParticipantById:
      (state) =>
      (id: string): Participant | undefined => {
        return state.participants.find((p) => p.participantId === id);
      },

    /**
     * Check if session is active
     */
    isSessionActive: (state): boolean => {
      return state.status === 'active' || state.status === 'ordering';
    },

    /**
     * Check if cart is locked
     */
    isCartLocked: (state): boolean => {
      return state.status === 'locked' || state.status === 'submitted';
    },

    /**
     * Get count of ready participants
     */
    readyCount: (state): number => {
      return state.participants.filter((p) => p.isConnected && p.isReady).length;
    },

    /**
     * Check if all connected participants are ready
     */
    allReady: (state): boolean => {
      const connected = state.participants.filter((p) => p.isConnected);
      return connected.length > 0 && connected.every((p) => p.isReady);
    },

    /**
     * Recent quick messages (last 10)
     */
    recentMessages: (state): QuickMessageEvent[] => {
      return state.quickMessages.slice(-10);
    },

    /**
     * Get active activity indicators (within last 5 seconds)
     */
    activeIndicators: (state): ActivityIndicator[] => {
      const now = Date.now();
      return state.activityIndicators.filter(
        (indicator) => now - indicator.timestamp < 5000 && indicator.participantId !== state.participantId
      );
    },

    /**
     * Get formatted activity text
     */
    activityText(): string | null {
      const indicators = this.activeIndicators;
      if (indicators.length === 0) return null;

      const names = indicators.map((i) => {
        const p = this.participants.find((p) => p.participantId === i.participantId);
        return p?.displayName || 'Quelqu\'un';
      });

      if (indicators.length === 1) {
        const action = indicators[0].action;
        const name = names[0];
        if (action === 'adding' && indicators[0].dishName) {
          return `${name} ajoute ${indicators[0].dishName}...`;
        }
        if (action === 'typing') {
          return `${name} écrit...`;
        }
        return `${name} consulte le menu...`;
      }

      return `${names.slice(0, 2).join(', ')}${names.length > 2 ? ` et ${names.length - 2} autre(s)` : ''} sont actifs...`;
    },
  },

  actions: {
    /**
     * Join or create a table session
     */
    async joinSession(restaurantId: string, tableNumber: string, displayName?: string): Promise<void> {
      this.isJoining = true;
      this.error = null;

      try {
        const participantId = getOrCreateParticipantId();

        const response = await api.tableSession.join({
          restaurantId,
          tableNumber,
          participantId,
          displayName,
        });

        const data = response.data as JoinSessionResponse;

        // Update state
        this.sessionCode = data.sessionCode;
        this.sessionId = data.sessionId;
        this.restaurantId = restaurantId;
        this.tableNumber = tableNumber;
        this.participantId = data.participant.participantId;
        this.displayName = data.participant.displayName;
        this.color = data.participant.color;
        this.isHost = data.participant.isHost;
        this.status = data.session.status;
        this.participants = data.session.participants;
        this.sharedCart = data.session.sharedCart;
        this.cartSubtotal = data.session.cartSubtotal;
        this.orderNotes = data.session.orderNotes;
        this.isSharedMode = true;

        // Persist session info for reconnection
        sessionStorage.setItem('menuqr_session_code', data.sessionCode);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Erreur lors de la connexion';
        this.error = message;
        throw error;
      } finally {
        this.isJoining = false;
      }
    },

    /**
     * Add item to shared cart
     */
    async addItem(dish: Dish, quantity: number, selectedOptions: SelectedOption[], notes?: string): Promise<void> {
      if (!this.sessionCode || !this.participantId) {
        throw new Error('Session non active');
      }

      try {
        await api.tableSession.addItem(this.sessionCode, {
          participantId: this.participantId,
          dishId: dish.id,
          quantity,
          selectedOptions,
          notes,
        });
        // Cart update will come via WebSocket
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Erreur lors de l\'ajout';
        this.error = message;
        throw error;
      }
    },

    /**
     * Update cart item quantity or notes
     */
    async updateItem(itemId: string, quantity?: number, notes?: string): Promise<void> {
      if (!this.sessionCode || !this.participantId) {
        throw new Error('Session non active');
      }

      try {
        await api.tableSession.updateItem(this.sessionCode, itemId, {
          participantId: this.participantId,
          quantity,
          notes,
        });
        // Update will come via WebSocket
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Erreur lors de la modification';
        this.error = message;
        throw error;
      }
    },

    /**
     * Remove item from cart
     */
    async removeItem(itemId: string): Promise<void> {
      if (!this.sessionCode || !this.participantId) {
        throw new Error('Session non active');
      }

      try {
        await api.tableSession.removeItem(this.sessionCode, itemId, this.participantId);
        // Update will come via WebSocket
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Erreur lors de la suppression';
        this.error = message;
        throw error;
      }
    },

    /**
     * Leave the session
     */
    async leaveSession(): Promise<void> {
      if (!this.sessionCode || !this.participantId) {
        return;
      }

      try {
        await api.tableSession.leave(this.sessionCode, this.participantId);
      } catch {
        // Ignore errors on leave
      } finally {
        this.resetState();
      }
    },

    /**
     * Update session status (host only)
     */
    async updateStatus(newStatus: TableSessionStatus): Promise<void> {
      if (!this.sessionCode || !this.participantId) {
        throw new Error('Session non active');
      }

      try {
        await api.tableSession.updateStatus(this.sessionCode, {
          participantId: this.participantId,
          status: newStatus,
        });
        // Update will come via WebSocket
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Erreur lors du changement de statut';
        this.error = message;
        throw error;
      }
    },

    /**
     * Toggle ready status
     */
    async toggleReady(): Promise<void> {
      if (!this.sessionCode || !this.participantId) {
        throw new Error('Session non active');
      }

      try {
        await api.tableSession.toggleReady(this.sessionCode, this.participantId);
        // Update will come via WebSocket
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Erreur lors du changement de statut';
        this.error = message;
        throw error;
      }
    },

    /**
     * Send quick message
     */
    async sendQuickMessage(messageType: QuickMessageType, customText?: string): Promise<void> {
      if (!this.sessionCode || !this.participantId) {
        throw new Error('Session non active');
      }

      try {
        await api.tableSession.sendQuickMessage(this.sessionCode, {
          participantId: this.participantId,
          messageType,
          customText,
        });
        // Message will come via WebSocket
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Erreur lors de l\'envoi du message';
        this.error = message;
        throw error;
      }
    },

    // ========================================
    // WebSocket Event Handlers
    // ========================================

    handleParticipantJoined(data: ParticipantJoinedEvent): void {
      // Add new participant if not already in list
      const exists = this.participants.find((p) => p.participantId === data.participant.participantId);
      if (!exists) {
        this.participants.push(data.participant);
      } else {
        // Update existing participant
        Object.assign(exists, data.participant);
      }
    },

    handleParticipantLeft(data: ParticipantLeftEvent): void {
      // Mark participant as disconnected
      const participant = this.participants.find((p) => p.participantId === data.participantId);
      if (participant) {
        participant.isConnected = false;
      }

      // Handle host transfer
      if (data.newHostId) {
        this.participants.forEach((p) => {
          p.isHost = p.participantId === data.newHostId;
        });

        if (this.participantId === data.newHostId) {
          this.isHost = true;
        }
      }
    },

    handleCartItemAdded(data: CartItemAddedEvent): void {
      // Check if item already exists (merged quantity)
      const existingIndex = this.sharedCart.findIndex((item) => item.itemId === data.item.itemId);
      if (existingIndex >= 0) {
        this.sharedCart[existingIndex] = data.item;
      } else {
        this.sharedCart.push(data.item);
      }
      this.cartSubtotal = data.cartSubtotal;
    },

    handleCartItemUpdated(data: CartItemUpdatedEvent): void {
      const index = this.sharedCart.findIndex((item) => item.itemId === data.itemId);
      if (index >= 0) {
        this.sharedCart[index] = data.item;
      }
      this.cartSubtotal = data.cartSubtotal;
    },

    handleCartItemRemoved(data: CartItemRemovedEvent): void {
      const index = this.sharedCart.findIndex((item) => item.itemId === data.itemId);
      if (index >= 0) {
        this.sharedCart.splice(index, 1);
      }
      this.cartSubtotal = data.cartSubtotal;
    },

    handleCartSync(data: CartSyncEvent): void {
      this.sharedCart = data.sharedCart;
      this.cartSubtotal = data.cartSubtotal;
      this.participants = data.participants;
      this.status = data.status;
    },

    handleStatusChanged(data: SessionStatusChangedEvent): void {
      this.status = data.status;
    },

    handleParticipantReady(data: ParticipantReadyEvent): void {
      const participant = this.participants.find((p) => p.participantId === data.participantId);
      if (participant) {
        participant.isReady = data.isReady;
      }
    },

    handleQuickMessage(data: QuickMessageEvent): void {
      this.quickMessages.push(data);
      // Keep only last 50 messages
      if (this.quickMessages.length > 50) {
        this.quickMessages = this.quickMessages.slice(-50);
      }
    },

    clearQuickMessages(): void {
      this.quickMessages = [];
    },

    setConnected(connected: boolean): void {
      this.isConnected = connected;
      if (connected) {
        this.reconnectAttempts = 0;
        this.lastReconnectAttempt = null;
      }
    },

    /**
     * Track reconnection attempt
     */
    trackReconnectAttempt(): void {
      this.reconnectAttempts++;
      this.lastReconnectAttempt = Date.now();
    },

    /**
     * Toggle sound notifications
     */
    toggleSound(): void {
      this.soundEnabled = !this.soundEnabled;
      // Persist preference
      localStorage.setItem('menuqr_sound_enabled', String(this.soundEnabled));
    },

    /**
     * Load sound preference
     */
    loadSoundPreference(): void {
      const saved = localStorage.getItem('menuqr_sound_enabled');
      if (saved !== null) {
        this.soundEnabled = saved === 'true';
      }
    },

    /**
     * Set activity indicator for a participant
     */
    setActivity(participantId: string, action: 'browsing' | 'adding' | 'typing', dishName?: string): void {
      const existing = this.activityIndicators.findIndex((i) => i.participantId === participantId);
      const indicator = {
        participantId,
        action,
        dishName,
        timestamp: Date.now(),
      };

      if (existing >= 0) {
        this.activityIndicators[existing] = indicator;
      } else {
        this.activityIndicators.push(indicator);
      }

      // Clean up old indicators
      this.cleanupActivityIndicators();
    },

    /**
     * Clear activity indicator for a participant
     */
    clearActivity(participantId: string): void {
      this.activityIndicators = this.activityIndicators.filter((i) => i.participantId !== participantId);
    },

    /**
     * Clean up old activity indicators
     */
    cleanupActivityIndicators(): void {
      const now = Date.now();
      this.activityIndicators = this.activityIndicators.filter((i) => now - i.timestamp < 10000);
    },

    /**
     * Clear session for clean state (used before rejoin)
     */
    clearSession(): void {
      this.sessionCode = null;
      this.sessionId = null;
      this.status = null;
      this.participants = [];
      this.sharedCart = [];
      this.cartSubtotal = 0;
      this.orderNotes = '';
      this.quickMessages = [];
      this.activityIndicators = [];
      this.isSharedMode = false;
      sessionStorage.removeItem('menuqr_session_code');
    },

    /**
     * Reset state
     */
    resetState(): void {
      this.sessionCode = null;
      this.sessionId = null;
      this.restaurantId = null;
      this.tableNumber = null;
      this.status = null;
      this.participantId = null;
      this.displayName = null;
      this.color = null;
      this.isHost = false;
      this.participants = [];
      this.sharedCart = [];
      this.cartSubtotal = 0;
      this.orderNotes = '';
      this.isJoining = false;
      this.isConnected = false;
      this.error = null;
      this.isSharedMode = false;
      this.quickMessages = [];
      this.activityIndicators = [];
      this.lastReconnectAttempt = null;
      this.reconnectAttempts = 0;

      sessionStorage.removeItem('menuqr_session_code');
    },
  },
});
