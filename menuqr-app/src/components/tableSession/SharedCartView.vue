<script setup lang="ts">
import { computed, ref } from 'vue';
import { useTableSessionStore } from '@/stores/tableSessionStore';
import { useTableSession } from '@/composables/useTableSession';
import SharedCartItem from './SharedCartItem.vue';
import ReadyStatusBar from './ReadyStatusBar.vue';

const sessionStore = useTableSessionStore();
const { updateItemQuantity, removeItem, toggleReady } = useTableSession();

// Handle ready toggle
const handleToggleReady = async () => {
  try {
    await toggleReady();
  } catch (error) {
    console.error('Failed to toggle ready status:', error);
  }
};

const emit = defineEmits<{
  (e: 'checkout'): void;
  (e: 'continueShopping'): void;
}>();

// Group view toggle
const groupByParticipant = ref(false);

// Cart items
const cartItems = computed(() => sessionStore.sharedCart);

// Items grouped by participant
const itemsByParticipant = computed(() => {
  const grouped: Record<string, typeof cartItems.value> = {};
  for (const item of cartItems.value) {
    if (!grouped[item.participantId]) {
      grouped[item.participantId] = [];
    }
    grouped[item.participantId].push(item);
  }
  return grouped;
});

// Get participant info
const getParticipant = (participantId: string) => {
  return sessionStore.participants.find(p => p.participantId === participantId);
};

// Subtotal by participant
const getParticipantSubtotal = (participantId: string): number => {
  return (itemsByParticipant.value[participantId] || [])
    .reduce((sum, item) => sum + item.totalPrice, 0);
};

// Format price
const formatPrice = (price: number): string => {
  return price.toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'XOF',
    minimumFractionDigits: 0,
  });
};

// Handle quantity changes
const handleIncrement = async (itemId: string, currentQty: number) => {
  await updateItemQuantity(itemId, currentQty + 1);
};

const handleDecrement = async (itemId: string, currentQty: number) => {
  if (currentQty > 1) {
    await updateItemQuantity(itemId, currentQty - 1);
  }
};

const handleRemove = async (itemId: string) => {
  await removeItem(itemId);
};

// Cart is locked?
const isLocked = computed(() => sessionStore.isCartLocked);
</script>

<template>
  <div class="shared-cart-view">
    <!-- Header -->
    <div class="cart-header">
      <div class="header-left">
        <h2>Panier partagé</h2>
        <span class="item-count">
          {{ sessionStore.totalItemCount }} article{{ sessionStore.totalItemCount > 1 ? 's' : '' }}
        </span>
      </div>

      <!-- View toggle -->
      <div class="view-toggle">
        <button
          class="toggle-btn"
          :class="{ active: !groupByParticipant }"
          @click="groupByParticipant = false"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="8" y1="6" x2="21" y2="6" />
            <line x1="8" y1="12" x2="21" y2="12" />
            <line x1="8" y1="18" x2="21" y2="18" />
            <line x1="3" y1="6" x2="3.01" y2="6" />
            <line x1="3" y1="12" x2="3.01" y2="12" />
            <line x1="3" y1="18" x2="3.01" y2="18" />
          </svg>
          Liste
        </button>
        <button
          class="toggle-btn"
          :class="{ active: groupByParticipant }"
          @click="groupByParticipant = true"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          Par personne
        </button>
      </div>
    </div>

    <!-- Ready status bar -->
    <ReadyStatusBar @toggle-ready="handleToggleReady" />

    <!-- Locked banner -->
    <div v-if="isLocked" class="locked-banner">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </svg>
      <span>Le panier est verrouillé par l'hôte</span>
    </div>

    <!-- Empty cart -->
    <div v-if="cartItems.length === 0" class="empty-cart">
      <div class="empty-icon">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="9" cy="21" r="1" />
          <circle cx="20" cy="21" r="1" />
          <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
        </svg>
      </div>
      <p>Le panier est vide</p>
      <button class="btn-primary" @click="emit('continueShopping')">
        Parcourir le menu
      </button>
    </div>

    <!-- Cart items - List view -->
    <div v-else-if="!groupByParticipant" class="cart-items">
      <SharedCartItem
        v-for="item in cartItems"
        :key="item.itemId"
        :item="item"
        :readonly="isLocked"
        @increment="handleIncrement(item.itemId, item.quantity)"
        @decrement="handleDecrement(item.itemId, item.quantity)"
        @remove="handleRemove(item.itemId)"
      />
    </div>

    <!-- Cart items - Grouped view -->
    <div v-else class="cart-grouped">
      <div
        v-for="(items, participantId) in itemsByParticipant"
        :key="participantId"
        class="participant-group"
      >
        <!-- Group header -->
        <div class="group-header">
          <div
            class="group-avatar"
            :style="{ backgroundColor: getParticipant(participantId)?.color || '#9ca3af' }"
          >
            {{ getParticipant(participantId)?.displayName?.charAt(0).toUpperCase() || '?' }}
          </div>
          <span class="group-name">
            {{ getParticipant(participantId)?.displayName || 'Inconnu' }}
            <span v-if="participantId === sessionStore.participantId" class="me-badge">Moi</span>
          </span>
          <span class="group-subtotal">{{ formatPrice(getParticipantSubtotal(participantId)) }}</span>
        </div>

        <!-- Group items -->
        <div class="group-items">
          <SharedCartItem
            v-for="item in items"
            :key="item.itemId"
            :item="item"
            :readonly="isLocked"
            @increment="handleIncrement(item.itemId, item.quantity)"
            @decrement="handleDecrement(item.itemId, item.quantity)"
            @remove="handleRemove(item.itemId)"
          />
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div v-if="cartItems.length > 0" class="cart-footer">
      <div class="total-section">
        <div class="total-row">
          <span>Total</span>
          <strong>{{ formatPrice(sessionStore.cartSubtotal) }}</strong>
        </div>
      </div>

      <div class="footer-actions">
        <button class="btn-secondary" @click="emit('continueShopping')">
          Continuer
        </button>
        <button
          class="btn-primary"
          @click="emit('checkout')"
          :disabled="isLocked && !sessionStore.isHost"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
          Commander
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.shared-cart-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #f9fafb;
}

.cart-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  background: white;
  border-bottom: 1px solid #e5e7eb;
}

.header-left h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: #111827;
}

.item-count {
  font-size: 13px;
  color: #6b7280;
}

.view-toggle {
  display: flex;
  background: #f3f4f6;
  border-radius: 8px;
  padding: 3px;
}

.toggle-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: none;
  background: transparent;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.2s;
}

.toggle-btn.active {
  background: white;
  color: #111827;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.locked-banner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px;
  background: #fef3c7;
  color: #92400e;
  font-size: 13px;
  font-weight: 500;
}

.empty-cart {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
  text-align: center;
}

.empty-icon {
  color: #d1d5db;
  margin-bottom: 16px;
}

.empty-cart p {
  margin: 0 0 20px;
  font-size: 15px;
  color: #6b7280;
}

.cart-items,
.cart-grouped {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.cart-items {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.participant-group {
  margin-bottom: 20px;
}

.participant-group:last-child {
  margin-bottom: 0;
}

.group-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: white;
  border-radius: 10px;
  margin-bottom: 10px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}

.group-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  color: white;
}

.group-name {
  flex: 1;
  font-size: 14px;
  font-weight: 600;
  color: #111827;
  display: flex;
  align-items: center;
  gap: 6px;
}

.me-badge {
  font-size: 10px;
  font-weight: 600;
  color: #4f46e5;
  background: #e0e7ff;
  padding: 2px 6px;
  border-radius: 4px;
}

.group-subtotal {
  font-size: 14px;
  font-weight: 700;
  color: #111827;
}

.group-items {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-left: 20px;
  border-left: 3px solid #e5e7eb;
}

.cart-footer {
  padding: 16px;
  background: white;
  border-top: 1px solid #e5e7eb;
}

.total-section {
  margin-bottom: 16px;
}

.total-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 16px;
  color: #374151;
}

.total-row strong {
  font-size: 22px;
  font-weight: 700;
  color: #111827;
}

.footer-actions {
  display: flex;
  gap: 12px;
}

.btn-secondary,
.btn-primary {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px 20px;
  border: none;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-secondary {
  background: #f3f4f6;
  color: #374151;
}

.btn-secondary:hover {
  background: #e5e7eb;
}

.btn-primary {
  background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
  color: white;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
}

.btn-primary:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(79, 70, 229, 0.4);
}

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
