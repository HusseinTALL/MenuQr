<script setup lang="ts">
/**
 * Order Confirmation View
 * Shows confirmation after shared cart submission with participant share breakdown
 */
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useTableSessionStore } from '@/stores/tableSessionStore';
import api from '@/services/api';

const route = useRoute();
const router = useRouter();
const sessionStore = useTableSessionStore();

const sessionCode = computed(() => route.params.sessionCode as string);
const loading = ref(true);
const error = ref<string | null>(null);

interface OrderDetails {
  orderId: string;
  orderNumber: string;
  status: string;
  total: number;
  subtotal: number;
  tip: number;
  paymentMode: 'together' | 'split';
  createdAt: string;
}

const orderDetails = ref<OrderDetails | null>(null);

// Get participant display name by ID
const getParticipantName = (participantId: string) => {
  const participant = sessionStore.participants.find(p => p.participantId === participantId);
  return participant?.displayName || 'Inconnu';
};

// Get participant color by ID
const getParticipantColor = (participantId: string) => {
  const participant = sessionStore.participants.find(p => p.participantId === participantId);
  return participant?.color || '#6366f1';
};

// Group items by participant
const itemsByParticipant = computed(() => {
  const groups: Record<string, {
    participantId: string;
    displayName: string;
    color: string;
    items: typeof sessionStore.sharedCart;
    subtotal: number;
  }> = {};

  sessionStore.sharedCart.forEach(item => {
    if (!groups[item.participantId]) {
      groups[item.participantId] = {
        participantId: item.participantId,
        displayName: getParticipantName(item.participantId),
        color: getParticipantColor(item.participantId),
        items: [],
        subtotal: 0,
      };
    }
    groups[item.participantId].items.push(item);
    groups[item.participantId].subtotal += item.totalPrice;
  });

  return Object.values(groups);
});

// Calculate my share
const myShare = computed(() => {
  if (!orderDetails.value) return 0;

  if (orderDetails.value.paymentMode === 'together') {
    // Split total equally
    const participantCount = sessionStore.participants.length || 1;
    return orderDetails.value.total / participantCount;
  } else {
    // My items only
    const myItems = sessionStore.sharedCart.filter(
      item => item.participantId === sessionStore.participantId
    );
    const mySubtotal = myItems.reduce((sum, item) => sum + item.totalPrice, 0);
    const tipRate = orderDetails.value.tip / (orderDetails.value.subtotal || 1);
    return mySubtotal * (1 + tipRate);
  }
});

// Format price
const formatPrice = (price: number) => {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'XOF',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
};

// Format date
const formatDate = (dateString: string) => {
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateString));
};

// Get status label
const getStatusLabel = (status: string) => {
  const labels: Record<string, string> = {
    pending: 'En attente',
    confirmed: 'Confirmée',
    preparing: 'En préparation',
    ready: 'Prête',
    served: 'Servie',
    completed: 'Terminée',
    cancelled: 'Annulée',
  };
  return labels[status] || status;
};

// Get status class
const getStatusClass = (status: string) => {
  const classes: Record<string, string> = {
    pending: 'status-pending',
    confirmed: 'status-confirmed',
    preparing: 'status-preparing',
    ready: 'status-ready',
    served: 'status-served',
    completed: 'status-completed',
    cancelled: 'status-cancelled',
  };
  return classes[status] || '';
};

// Load order details
const loadOrderDetails = async () => {
  try {
    loading.value = true;
    error.value = null;

    // Get session to retrieve order info
    const response = await api.tableSessions.getSession(sessionCode.value);

    if (response.data.success && response.data.data) {
      const session = response.data.data;

      if (session.orderId) {
        orderDetails.value = {
          orderId: session.orderId._id || session.orderId,
          orderNumber: session.orderId.orderNumber || `#${String(session.orderId._id || session.orderId).slice(-6).toUpperCase()}`,
          status: session.orderId.status || 'pending',
          total: session.orderId.total || session.cartSubtotal,
          subtotal: session.cartSubtotal,
          tip: (session.orderId.total || session.cartSubtotal) - session.cartSubtotal,
          paymentMode: session.paymentMode || 'together',
          createdAt: session.submittedAt || session.updatedAt,
        };
      }
    }
  } catch (err) {
    console.error('Failed to load order details:', err);
    error.value = 'Impossible de charger les détails de la commande';
  } finally {
    loading.value = false;
  }
};

// Go back to menu
const backToMenu = () => {
  router.push({
    name: 'customer-menu',
    params: { restaurantSlug: route.params.restaurantSlug },
  });
};

// Start new session
const startNewSession = () => {
  sessionStore.clearSession();
  router.push({
    name: 'customer-menu',
    params: { restaurantSlug: route.params.restaurantSlug },
  });
};

onMounted(() => {
  loadOrderDetails();
});
</script>

<template>
  <div class="order-confirmation-view">
    <!-- Loading State -->
    <div v-if="loading" class="loading-state">
      <div class="spinner"></div>
      <p>Chargement de la confirmation...</p>
    </div>

    <!-- Error State -->
    <div v-else-if="error" class="error-state">
      <span class="error-icon">⚠️</span>
      <p>{{ error }}</p>
      <button class="retry-btn" @click="loadOrderDetails">
        Réessayer
      </button>
    </div>

    <!-- Confirmation Content -->
    <template v-else>
      <!-- Success Header -->
      <header class="success-header">
        <div class="success-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M8 12l2.5 2.5L16 9" />
          </svg>
        </div>
        <h1>Commande envoyée !</h1>
        <p class="order-number" v-if="orderDetails">
          {{ orderDetails.orderNumber }}
        </p>
      </header>

      <!-- Order Status -->
      <section class="status-section" v-if="orderDetails">
        <div class="status-badge" :class="getStatusClass(orderDetails.status)">
          {{ getStatusLabel(orderDetails.status) }}
        </div>
        <p class="status-time">
          {{ formatDate(orderDetails.createdAt) }}
        </p>
      </section>

      <!-- My Share Card -->
      <section class="my-share-section">
        <div class="share-card">
          <span class="share-label">
            {{ orderDetails?.paymentMode === 'together' ? 'Ma part (divisé équitablement)' : 'Ma part (mes articles)' }}
          </span>
          <span class="share-amount">{{ formatPrice(myShare) }}</span>
        </div>
      </section>

      <!-- Total Summary -->
      <section class="total-section" v-if="orderDetails">
        <div class="total-row">
          <span>Sous-total</span>
          <span>{{ formatPrice(orderDetails.subtotal) }}</span>
        </div>
        <div class="total-row" v-if="orderDetails.tip > 0">
          <span>Pourboire</span>
          <span>{{ formatPrice(orderDetails.tip) }}</span>
        </div>
        <div class="total-row total-final">
          <span>Total commande</span>
          <span>{{ formatPrice(orderDetails.total) }}</span>
        </div>
      </section>

      <!-- Breakdown by Participant -->
      <section class="breakdown-section">
        <h2>Répartition par personne</h2>

        <div
          v-for="group in itemsByParticipant"
          :key="group.participantId"
          class="participant-breakdown"
        >
          <div class="participant-header">
            <div class="participant-info">
              <span
                class="participant-dot"
                :style="{ backgroundColor: group.color }"
              ></span>
              <span class="participant-name">
                {{ group.displayName }}
                <span v-if="group.participantId === sessionStore.participantId" class="me-badge">
                  (moi)
                </span>
              </span>
            </div>
            <span class="participant-total">{{ formatPrice(group.subtotal) }}</span>
          </div>

          <ul class="participant-items">
            <li v-for="item in group.items" :key="item.itemId" class="item-row">
              <span class="item-qty">{{ item.quantity }}×</span>
              <span class="item-name">{{ item.dishName }}</span>
              <span class="item-price">{{ formatPrice(item.totalPrice) }}</span>
            </li>
          </ul>
        </div>
      </section>

      <!-- Participants Info -->
      <section class="participants-section">
        <h2>Participants ({{ sessionStore.participants.length }})</h2>
        <div class="participants-grid">
          <div
            v-for="participant in sessionStore.participants"
            :key="participant.participantId"
            class="participant-chip"
          >
            <span
              class="chip-dot"
              :style="{ backgroundColor: participant.color }"
            ></span>
            <span class="chip-name">{{ participant.displayName }}</span>
            <span v-if="participant.isHost" class="host-badge">Hôte</span>
          </div>
        </div>
      </section>

      <!-- Actions -->
      <section class="actions-section">
        <button class="action-btn secondary" @click="backToMenu">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
            <path d="M9 22V12h6v10" />
          </svg>
          Retour au menu
        </button>
        <button class="action-btn primary" @click="startNewSession">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Nouvelle commande
        </button>
      </section>

      <!-- Info Footer -->
      <footer class="info-footer">
        <p>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4M12 8h.01" />
          </svg>
          Le serveur viendra prendre votre paiement.
        </p>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.order-confirmation-view {
  min-height: 100vh;
  background: linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 50%, #f0fdfa 100%);
  padding: 1rem;
  padding-bottom: 2rem;
}

/* Loading & Error States */
.loading-state,
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
  gap: 1rem;
  color: #64748b;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid #e2e8f0;
  border-top-color: #10b981;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.error-icon {
  font-size: 3rem;
}

.retry-btn {
  padding: 0.75rem 1.5rem;
  background: #6366f1;
  color: white;
  border: none;
  border-radius: 8px;
  font-weight: 500;
  cursor: pointer;
}

/* Success Header */
.success-header {
  text-align: center;
  padding: 2rem 1rem;
}

.success-icon {
  width: 80px;
  height: 80px;
  margin: 0 auto 1rem;
  background: linear-gradient(135deg, #10b981, #059669);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  animation: scaleIn 0.5s ease-out;
}

@keyframes scaleIn {
  0% { transform: scale(0); opacity: 0; }
  50% { transform: scale(1.1); }
  100% { transform: scale(1); opacity: 1; }
}

.success-icon svg {
  width: 48px;
  height: 48px;
  color: white;
}

.success-header h1 {
  font-size: 1.5rem;
  font-weight: 700;
  color: #111827;
  margin: 0 0 0.5rem;
}

.order-number {
  font-size: 1.125rem;
  font-weight: 600;
  color: #6366f1;
  font-family: monospace;
}

/* Status Section */
.status-section {
  text-align: center;
  margin-bottom: 1.5rem;
}

.status-badge {
  display: inline-block;
  padding: 0.5rem 1rem;
  border-radius: 20px;
  font-size: 0.875rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
}

.status-pending { background: #fef3c7; color: #92400e; }
.status-confirmed { background: #dbeafe; color: #1e40af; }
.status-preparing { background: #fce7f3; color: #9d174d; }
.status-ready { background: #d1fae5; color: #065f46; }
.status-served { background: #e0e7ff; color: #3730a3; }
.status-completed { background: #d1fae5; color: #065f46; }
.status-cancelled { background: #fee2e2; color: #991b1b; }

.status-time {
  font-size: 0.875rem;
  color: #64748b;
}

/* My Share Section */
.my-share-section {
  margin-bottom: 1.5rem;
}

.share-card {
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  border-radius: 16px;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  box-shadow: 0 10px 30px rgba(99, 102, 241, 0.3);
}

.share-label {
  font-size: 0.875rem;
  color: rgba(255, 255, 255, 0.9);
}

.share-amount {
  font-size: 2rem;
  font-weight: 700;
  color: white;
}

/* Total Section */
.total-section {
  background: white;
  border-radius: 12px;
  padding: 1rem;
  margin-bottom: 1.5rem;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}

.total-row {
  display: flex;
  justify-content: space-between;
  padding: 0.5rem 0;
  font-size: 0.9375rem;
  color: #4b5563;
}

.total-row.total-final {
  border-top: 1px solid #e5e7eb;
  margin-top: 0.5rem;
  padding-top: 1rem;
  font-weight: 700;
  font-size: 1.125rem;
  color: #111827;
}

/* Breakdown Section */
.breakdown-section {
  margin-bottom: 1.5rem;
}

.breakdown-section h2 {
  font-size: 1rem;
  font-weight: 600;
  color: #374151;
  margin-bottom: 1rem;
}

.participant-breakdown {
  background: white;
  border-radius: 12px;
  padding: 1rem;
  margin-bottom: 0.75rem;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}

.participant-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid #f3f4f6;
}

.participant-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.participant-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.participant-name {
  font-weight: 600;
  color: #111827;
}

.me-badge {
  font-size: 0.75rem;
  font-weight: 400;
  color: #6366f1;
}

.participant-total {
  font-weight: 700;
  color: #10b981;
}

.participant-items {
  list-style: none;
  padding: 0;
  margin: 0;
}

.item-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0;
  font-size: 0.875rem;
  color: #4b5563;
}

.item-qty {
  font-weight: 500;
  color: #9ca3af;
  min-width: 2rem;
}

.item-name {
  flex: 1;
}

.item-price {
  font-weight: 500;
  color: #374151;
}

/* Participants Section */
.participants-section {
  margin-bottom: 1.5rem;
}

.participants-section h2 {
  font-size: 1rem;
  font-weight: 600;
  color: #374151;
  margin-bottom: 0.75rem;
}

.participants-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.participant-chip {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.5rem 0.75rem;
  background: white;
  border-radius: 20px;
  font-size: 0.875rem;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.chip-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.chip-name {
  color: #374151;
}

.host-badge {
  font-size: 0.625rem;
  padding: 0.125rem 0.375rem;
  background: #fef3c7;
  color: #92400e;
  border-radius: 4px;
  font-weight: 600;
  text-transform: uppercase;
}

/* Actions Section */
.actions-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 1rem;
  border-radius: 12px;
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;
  border: none;
  transition: all 0.2s;
}

.action-btn svg {
  width: 20px;
  height: 20px;
}

.action-btn.secondary {
  background: white;
  color: #374151;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.action-btn.secondary:hover {
  background: #f9fafb;
}

.action-btn.primary {
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: white;
  box-shadow: 0 4px 15px rgba(99, 102, 241, 0.4);
}

.action-btn.primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(99, 102, 241, 0.5);
}

/* Info Footer */
.info-footer {
  text-align: center;
}

.info-footer p {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: #64748b;
  background: white;
  padding: 0.75rem 1rem;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.info-footer svg {
  width: 18px;
  height: 18px;
  color: #6366f1;
}
</style>
</template>
