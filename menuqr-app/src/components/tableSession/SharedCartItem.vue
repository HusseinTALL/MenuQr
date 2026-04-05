<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useTableSessionStore } from '@/stores/tableSessionStore';
import type { SharedCartItem } from '@/types/tableSession';

const props = defineProps<{
  item: SharedCartItem;
  readonly?: boolean;
  isNew?: boolean;
}>();

const emit = defineEmits<{
  (e: 'increment'): void;
  (e: 'decrement'): void;
  (e: 'remove'): void;
}>();

const sessionStore = useTableSessionStore();

// Animation states
const isAnimating = ref(false);
const animationType = ref<'increment' | 'decrement' | 'pulse' | null>(null);
const isRemoving = ref(false);

// Watch for quantity changes to trigger animation
const previousQuantity = ref(props.item.quantity);
watch(() => props.item.quantity, (newQty, oldQty) => {
  if (newQty !== oldQty) {
    animationType.value = newQty > oldQty ? 'increment' : 'decrement';
    isAnimating.value = true;
    setTimeout(() => {
      isAnimating.value = false;
      animationType.value = null;
    }, 300);
  }
  previousQuantity.value = newQty;
});

// Handle increment with animation
const handleIncrement = () => {
  animationType.value = 'increment';
  isAnimating.value = true;
  emit('increment');
};

// Handle decrement with animation
const handleDecrement = () => {
  if (props.item.quantity <= 1) { return; }
  animationType.value = 'decrement';
  isAnimating.value = true;
  emit('decrement');
};

// Handle remove with animation
const handleRemove = () => {
  isRemoving.value = true;
  setTimeout(() => {
    emit('remove');
  }, 200);
};

const owner = computed(() => {
  return sessionStore.participants.find(p => p.participantId === props.item.participantId);
});

const isMyItem = computed(() => {
  return props.item.participantId === sessionStore.participantId;
});

const canModify = computed(() => {
  if (props.readonly) { return false; }
  // Can modify if it's my item or I'm the host
  return isMyItem.value || sessionStore.isHost;
});

const formatPrice = (price: number): string => {
  return price.toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'XOF',
    minimumFractionDigits: 0,
  });
};

const optionsSummary = computed(() => {
  if (!props.item.selectedOptions || props.item.selectedOptions.length === 0) {
    return null;
  }
  return props.item.selectedOptions
    .map(opt => opt.choices.map(c => c.name).join(', '))
    .filter(Boolean)
    .join(' · ');
});
</script>

<template>
  <div
    class="shared-cart-item"
    :class="{
      'is-mine': isMyItem,
      'is-new': isNew,
      'is-removing': isRemoving,
      'is-animating': isAnimating,
      'anim-increment': animationType === 'increment',
      'anim-decrement': animationType === 'decrement',
    }"
  >
    <!-- Owner indicator (colored bar) -->
    <div
      class="owner-bar"
      :style="{ backgroundColor: owner?.color || '#9ca3af' }"
    ></div>

    <!-- Item content -->
    <div class="item-content">
      <!-- Image -->
      <div class="item-image">
        <img
          v-if="item.dishImage"
          :src="item.dishImage"
          :alt="item.dishName"
        />
        <div v-else class="image-placeholder">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M4 7h16M4 11h16M4 15h10M4 19h6" />
          </svg>
        </div>
      </div>

      <!-- Details -->
      <div class="item-details">
        <div class="item-header">
          <h4 class="item-name">{{ item.dishName }}</h4>
          <div class="owner-badge" :style="{ backgroundColor: owner?.color || '#9ca3af' }">
            {{ owner?.displayName?.charAt(0).toUpperCase() || '?' }}
          </div>
        </div>

        <p v-if="optionsSummary" class="item-options">
          {{ optionsSummary }}
        </p>

        <p v-if="item.notes" class="item-notes">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          {{ item.notes }}
        </p>

        <div class="item-footer">
          <span class="item-price">{{ formatPrice(item.totalPrice) }}</span>

          <!-- Quantity controls -->
          <div class="quantity-controls" v-if="canModify">
            <button
              class="qty-btn"
              @click="handleDecrement"
              :disabled="item.quantity <= 1"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
            <span class="qty-value" :class="{ 'qty-animate': isAnimating }">{{ item.quantity }}</span>
            <button class="qty-btn" @click="handleIncrement">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
          </div>
          <div v-else class="quantity-readonly">
            x{{ item.quantity }}
          </div>
        </div>
      </div>

      <!-- Remove button -->
      <button
        v-if="canModify"
        class="remove-btn"
        @click="handleRemove"
        title="Supprimer"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.shared-cart-item {
  display: flex;
  background: white;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  border: 1px solid #e5e7eb;
  transition: all 0.2s;
}

.shared-cart-item:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.shared-cart-item.is-mine {
  border-color: #c7d2fe;
  background: linear-gradient(to right, #fafbff, white);
}

.owner-bar {
  width: 4px;
  flex-shrink: 0;
}

.item-content {
  flex: 1;
  display: flex;
  padding: 12px;
  gap: 12px;
}

.item-image {
  width: 64px;
  height: 64px;
  border-radius: 8px;
  overflow: hidden;
  flex-shrink: 0;
}

.item-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.image-placeholder {
  width: 100%;
  height: 100%;
  background: #f3f4f6;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
}

.item-details {
  flex: 1;
  min-width: 0;
}

.item-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.item-name {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: #111827;
  line-height: 1.3;
}

.owner-badge {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 600;
  color: white;
  flex-shrink: 0;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}

.item-options {
  margin: 4px 0 0;
  font-size: 12px;
  color: #6b7280;
}

.item-notes {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 4px 0 0;
  font-size: 11px;
  color: #9ca3af;
  font-style: italic;
}

.item-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
}

.item-price {
  font-size: 14px;
  font-weight: 700;
  color: #111827;
}

.quantity-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #f3f4f6;
  border-radius: 8px;
  padding: 4px;
}

.qty-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  background: white;
  border: none;
  border-radius: 6px;
  color: #374151;
  cursor: pointer;
  transition: all 0.2s;
}

.qty-btn:hover:not(:disabled) {
  background: #4f46e5;
  color: white;
}

.qty-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.qty-value {
  font-size: 14px;
  font-weight: 600;
  color: #111827;
  min-width: 20px;
  text-align: center;
}

.quantity-readonly {
  font-size: 13px;
  color: #6b7280;
  background: #f3f4f6;
  padding: 4px 10px;
  border-radius: 6px;
}

.remove-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: transparent;
  border: none;
  color: #9ca3af;
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.2s;
  margin-left: auto;
  flex-shrink: 0;
}

.remove-btn:hover {
  background: #fef2f2;
  color: #ef4444;
}

/* ============================
   Animations
   ============================ */

/* New item animation */
.is-new {
  animation: slideInRight 0.4s ease-out;
}

@keyframes slideInRight {
  0% {
    opacity: 0;
    transform: translateX(30px);
  }
  100% {
    opacity: 1;
    transform: translateX(0);
  }
}

/* Removing animation */
.is-removing {
  animation: slideOutRight 0.2s ease-in forwards;
}

@keyframes slideOutRight {
  0% {
    opacity: 1;
    transform: translateX(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateX(50px) scale(0.95);
  }
}

/* Increment animation */
.anim-increment {
  animation: pulseGreen 0.3s ease-out;
}

@keyframes pulseGreen {
  0% {
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  }
  50% {
    box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.2), 0 4px 12px rgba(16, 185, 129, 0.15);
  }
  100% {
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  }
}

/* Decrement animation */
.anim-decrement {
  animation: pulseAmber 0.3s ease-out;
}

@keyframes pulseAmber {
  0% {
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  }
  50% {
    box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.2), 0 4px 12px rgba(245, 158, 11, 0.15);
  }
  100% {
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  }
}

/* Quantity value animation */
.qty-animate {
  animation: popValue 0.3s ease-out;
}

@keyframes popValue {
  0% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.3);
    color: #4f46e5;
  }
  100% {
    transform: scale(1);
  }
}

/* Hover effect for quantity buttons */
.qty-btn {
  position: relative;
  overflow: hidden;
}

.qty-btn::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle, rgba(79, 70, 229, 0.3) 0%, transparent 70%);
  opacity: 0;
  transform: scale(0);
  transition: all 0.3s;
}

.qty-btn:active::after {
  opacity: 1;
  transform: scale(2);
}
</style>
