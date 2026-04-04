<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useTableSessionStore } from '@/stores/tableSessionStore';
import { useTableSession } from '@/composables/useTableSession';
import { useMenuStore } from '@/stores/menuStore';
import SharedCartItem from '@/components/tableSession/SharedCartItem.vue';
import ReadyStatusBar from '@/components/tableSession/ReadyStatusBar.vue';

const router = useRouter();
const sessionStore = useTableSessionStore();
const menuStore = useMenuStore();
const { toggleReady, updateItemQuantity, removeItem } = useTableSession();

// Payment mode
type PaymentMode = 'together' | 'split';
const paymentMode = ref<PaymentMode>('together');

// Tip percentage
const tipPercentage = ref(0);
const tipOptions = [0, 5, 10, 15];

// Order notes
const orderNotes = ref(sessionStore.orderNotes || '');

// Loading state
const isSubmitting = ref(false);
const error = ref<string | null>(null);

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

// Calculations
const subtotal = computed(() => sessionStore.cartSubtotal);
const tipAmount = computed(() => Math.round(subtotal.value * tipPercentage.value / 100));
const total = computed(() => subtotal.value + tipAmount.value);

// My share (for split payment)
const mySubtotal = computed(() => getParticipantSubtotal(sessionStore.participantId || ''));
const myTipAmount = computed(() => Math.round(mySubtotal.value * tipPercentage.value / 100));
const myTotal = computed(() => mySubtotal.value + myTipAmount.value);

// Connected participants count
const connectedCount = computed(() =>
  sessionStore.participants.filter(p => p.isConnected).length
);

// Ready status
const readyCount = computed(() => sessionStore.readyCount);
const allReady = computed(() => sessionStore.allReady);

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

// Handle ready toggle
const handleToggleReady = async () => {
  try {
    await toggleReady();
  } catch (err) {
    console.error('Failed to toggle ready:', err);
  }
};

// Go back
const goBack = () => {
  router.back();
};

// Submit order
const submitOrder = async () => {
  if (!allReady.value && connectedCount.value > 1) {
    error.value = 'Tous les participants doivent être prêts pour commander';
    return;
  }

  if (cartItems.value.length === 0) {
    error.value = 'Le panier est vide';
    return;
  }

  isSubmitting.value = true;
  error.value = null;

  try {
    // TODO: Call API to submit order
    // const result = await api.tableSession.submitOrder(sessionStore.sessionCode, {
    //   participantId: sessionStore.participantId,
    //   paymentMode: paymentMode.value,
    //   tipPercentage: tipPercentage.value,
    //   orderNotes: orderNotes.value,
    // });

    // For now, just navigate to a confirmation page
    router.push({
      name: 'shared-order-confirmation',
      params: { sessionCode: sessionStore.sessionCode },
    });
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erreur lors de la soumission';
  } finally {
    isSubmitting.value = false;
  }
};

// Check session on mount
onMounted(() => {
  if (!sessionStore.isSharedMode || !sessionStore.sessionCode) {
    router.replace('/');
  }
});
</script>

<template>
  <div class="checkout-view">
    <!-- Header -->
    <header class="checkout-header">
      <button class="back-btn" @click="goBack">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
      </button>
      <div class="header-content">
        <h1>Valider la commande</h1>
        <p class="restaurant-name">{{ menuStore.restaurant?.name }}</p>
      </div>
    </header>

    <!-- Ready Status -->
    <ReadyStatusBar @toggle-ready="handleToggleReady" />

    <!-- Main Content -->
    <main class="checkout-content">
      <!-- Error message -->
      <div v-if="error" class="error-banner">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <span>{{ error }}</span>
        <button @click="error = null">×</button>
      </div>

      <!-- Order items by participant -->
      <section class="order-items-section">
        <h2>Récapitulatif</h2>

        <div
          v-for="(items, participantId) in itemsByParticipant"
          :key="participantId"
          class="participant-section"
        >
          <!-- Participant header -->
          <div class="participant-header">
            <div
              class="participant-avatar"
              :style="{ backgroundColor: getParticipant(participantId)?.color || '#9ca3af' }"
            >
              {{ getParticipant(participantId)?.displayName?.charAt(0).toUpperCase() || '?' }}
            </div>
            <span class="participant-name">
              {{ getParticipant(participantId)?.displayName || 'Inconnu' }}
              <span v-if="participantId === sessionStore.participantId" class="me-badge">Moi</span>
            </span>
            <span class="participant-subtotal">{{ formatPrice(getParticipantSubtotal(participantId)) }}</span>
          </div>

          <!-- Items -->
          <div class="participant-items">
            <SharedCartItem
              v-for="item in items"
              :key="item.itemId"
              :item="item"
              :readonly="isSubmitting"
              @increment="handleIncrement(item.itemId, item.quantity)"
              @decrement="handleDecrement(item.itemId, item.quantity)"
              @remove="handleRemove(item.itemId)"
            />
          </div>
        </div>
      </section>

      <!-- Payment Mode -->
      <section class="payment-mode-section">
        <h2>Mode de paiement</h2>
        <div class="payment-options">
          <button
            class="payment-option"
            :class="{ active: paymentMode === 'together' }"
            @click="paymentMode = 'together'"
          >
            <div class="option-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <span class="option-label">Payer ensemble</span>
            <span class="option-amount">{{ formatPrice(total) }}</span>
          </button>

          <button
            class="payment-option"
            :class="{ active: paymentMode === 'split' }"
            @click="paymentMode = 'split'"
          >
            <div class="option-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <line x1="19" y1="8" x2="19" y2="14" />
                <line x1="22" y1="11" x2="16" y2="11" />
              </svg>
            </div>
            <span class="option-label">Chacun sa part</span>
            <span class="option-amount">{{ formatPrice(myTotal) }}</span>
          </button>
        </div>
      </section>

      <!-- Tip -->
      <section class="tip-section">
        <h2>Pourboire</h2>
        <div class="tip-options">
          <button
            v-for="tip in tipOptions"
            :key="tip"
            class="tip-btn"
            :class="{ active: tipPercentage === tip }"
            @click="tipPercentage = tip"
          >
            {{ tip === 0 ? 'Pas de pourboire' : `${tip}%` }}
          </button>
        </div>
      </section>

      <!-- Order Notes -->
      <section class="notes-section">
        <h2>Instructions spéciales</h2>
        <textarea
          v-model="orderNotes"
          placeholder="Allergies, préférences de cuisson..."
          rows="2"
        ></textarea>
      </section>

      <!-- Summary -->
      <section class="summary-section">
        <div class="summary-row">
          <span>Sous-total</span>
          <span>{{ formatPrice(paymentMode === 'split' ? mySubtotal : subtotal) }}</span>
        </div>
        <div v-if="tipAmount > 0" class="summary-row">
          <span>Pourboire ({{ tipPercentage }}%)</span>
          <span>{{ formatPrice(paymentMode === 'split' ? myTipAmount : tipAmount) }}</span>
        </div>
        <div class="summary-row total">
          <span>Total {{ paymentMode === 'split' ? '(ma part)' : '' }}</span>
          <strong>{{ formatPrice(paymentMode === 'split' ? myTotal : total) }}</strong>
        </div>
      </section>
    </main>

    <!-- Footer -->
    <footer class="checkout-footer">
      <div v-if="!allReady && connectedCount > 1" class="waiting-message">
        <span class="waiting-dot"></span>
        En attente de {{ connectedCount - readyCount }} participant{{ connectedCount - readyCount > 1 ? 's' : '' }}...
      </div>

      <button
        class="submit-btn"
        :disabled="isSubmitting || (!allReady && connectedCount > 1)"
        @click="submitOrder"
      >
        <span v-if="isSubmitting">
          <svg class="spinner" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10" opacity="0.25" />
            <path d="M12 2a10 10 0 0 1 10 10" />
          </svg>
          Envoi en cours...
        </span>
        <span v-else>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
          Commander · {{ formatPrice(paymentMode === 'split' ? myTotal : total) }}
        </span>
      </button>
    </footer>
  </div>
</template>

<style scoped>
.checkout-view {
  min-height: 100vh;
  background: #f9fafb;
  display: flex;
  flex-direction: column;
}

.checkout-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: white;
  border-bottom: 1px solid #e5e7eb;
  position: sticky;
  top: 0;
  z-index: 50;
}

.back-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background: #f3f4f6;
  border: none;
  border-radius: 10px;
  color: #374151;
  cursor: pointer;
  transition: background 0.2s;
}

.back-btn:hover {
  background: #e5e7eb;
}

.header-content h1 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: #111827;
}

.restaurant-name {
  margin: 2px 0 0;
  font-size: 13px;
  color: #6b7280;
}

.checkout-content {
  flex: 1;
  padding: 16px;
  padding-bottom: 140px;
}

.error-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 10px;
  color: #dc2626;
  font-size: 14px;
  margin-bottom: 16px;
}

.error-banner button {
  margin-left: auto;
  background: none;
  border: none;
  font-size: 20px;
  cursor: pointer;
  color: #dc2626;
}

.order-items-section h2,
.payment-mode-section h2,
.tip-section h2,
.notes-section h2 {
  margin: 0 0 12px;
  font-size: 16px;
  font-weight: 600;
  color: #111827;
}

.participant-section {
  margin-bottom: 20px;
}

.participant-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: white;
  border-radius: 10px;
  margin-bottom: 10px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.participant-avatar {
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

.participant-name {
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

.participant-subtotal {
  font-size: 14px;
  font-weight: 700;
  color: #111827;
}

.participant-items {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-left: 16px;
  border-left: 3px solid #e5e7eb;
}

.payment-mode-section {
  margin-top: 24px;
}

.payment-options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.payment-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 16px;
  background: white;
  border: 2px solid #e5e7eb;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.payment-option:hover {
  border-color: #c7d2fe;
}

.payment-option.active {
  border-color: #4f46e5;
  background: linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%);
}

.option-icon {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f3f4f6;
  border-radius: 12px;
  color: #6b7280;
}

.payment-option.active .option-icon {
  background: #4f46e5;
  color: white;
}

.option-label {
  font-size: 13px;
  font-weight: 600;
  color: #374151;
}

.option-amount {
  font-size: 16px;
  font-weight: 700;
  color: #111827;
}

.tip-section {
  margin-top: 24px;
}

.tip-options {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.tip-btn {
  padding: 10px 16px;
  background: white;
  border: 2px solid #e5e7eb;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  color: #374151;
  cursor: pointer;
  transition: all 0.2s;
}

.tip-btn:hover {
  border-color: #c7d2fe;
}

.tip-btn.active {
  border-color: #4f46e5;
  background: #4f46e5;
  color: white;
}

.notes-section {
  margin-top: 24px;
}

.notes-section textarea {
  width: 100%;
  padding: 12px;
  background: white;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  font-size: 14px;
  color: #374151;
  resize: none;
}

.notes-section textarea:focus {
  outline: none;
  border-color: #4f46e5;
  box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1);
}

.summary-section {
  margin-top: 24px;
  padding: 16px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.summary-row {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  color: #6b7280;
  margin-bottom: 8px;
}

.summary-row.total {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #e5e7eb;
  font-size: 16px;
  color: #111827;
}

.summary-row.total strong {
  font-size: 20px;
  font-weight: 700;
}

.checkout-footer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 16px;
  background: white;
  border-top: 1px solid #e5e7eb;
  box-shadow: 0 -4px 12px rgba(0, 0, 0, 0.05);
}

.waiting-message {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 13px;
  color: #f59e0b;
}

.waiting-dot {
  width: 8px;
  height: 8px;
  background: #f59e0b;
  border-radius: 50%;
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

.submit-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px;
  background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
  border: none;
  border-radius: 12px;
  font-size: 16px;
  font-weight: 600;
  color: white;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
  transition: all 0.2s;
}

.submit-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(79, 70, 229, 0.4);
}

.submit-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
