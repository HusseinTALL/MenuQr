<script setup lang="ts">
/**
 * Floating Cart Button
 * Shows cart count with animation when items are added
 */
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useTableSessionStore } from '@/stores/tableSessionStore';

const router = useRouter();
const sessionStore = useTableSessionStore();

// Animation state
const isAnimating = ref(false);
const prevCount = ref(sessionStore.totalItemCount);

// Watch for count changes
watch(() => sessionStore.totalItemCount, (newCount, oldCount) => {
  if (newCount !== oldCount) {
    isAnimating.value = true;
    prevCount.value = newCount;
    setTimeout(() => {
      isAnimating.value = false;
    }, 500);
  }
});

// Cart item count
const itemCount = computed(() => sessionStore.totalItemCount);

// Subtotal
const subtotal = computed(() => {
  return sessionStore.cartSubtotal.toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'XOF',
    minimumFractionDigits: 0,
  });
});

// Navigate to cart
const goToCart = () => {
  if (sessionStore.sessionCode && sessionStore.tableNumber && sessionStore.restaurantId) {
    router.push({
      name: 'shared-cart',
      params: {
        restaurantSlug: sessionStore.restaurantId, // Will need adjustment if using slug
        tableNumber: sessionStore.tableNumber,
      },
    });
  }
};
</script>

<template>
  <Transition name="cart-btn">
    <button
      v-if="itemCount > 0"
      class="floating-cart-btn"
      :class="{ 'is-animating': isAnimating }"
      @click="goToCart"
    >
      <!-- Cart icon -->
      <div class="cart-icon">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="9" cy="21" r="1" />
          <circle cx="20" cy="21" r="1" />
          <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
        </svg>

        <!-- Badge -->
        <span class="cart-badge" :class="{ 'badge-pop': isAnimating }">
          {{ itemCount }}
        </span>
      </div>

      <!-- Text -->
      <div class="cart-info">
        <span class="cart-label">Panier</span>
        <span class="cart-subtotal">{{ subtotal }}</span>
      </div>

      <!-- Arrow -->
      <svg class="arrow-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="9 18 15 12 9 6" />
      </svg>
    </button>
  </Transition>
</template>

<style scoped>
.floating-cart-btn {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;

  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
  border: none;
  border-radius: 50px;
  box-shadow:
    0 10px 30px rgba(79, 70, 229, 0.4),
    0 2px 10px rgba(0, 0, 0, 0.1);
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.floating-cart-btn:hover {
  transform: translateX(-50%) translateY(-2px);
  box-shadow:
    0 14px 40px rgba(79, 70, 229, 0.5),
    0 4px 15px rgba(0, 0, 0, 0.15);
}

.floating-cart-btn:active {
  transform: translateX(-50%) translateY(0);
}

.floating-cart-btn.is-animating {
  animation: buttonPulse 0.5s ease-out;
}

@keyframes buttonPulse {
  0% {
    transform: translateX(-50%) scale(1);
  }
  50% {
    transform: translateX(-50%) scale(1.05);
  }
  100% {
    transform: translateX(-50%) scale(1);
  }
}

/* Cart icon with badge */
.cart-icon {
  position: relative;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
}

.cart-badge {
  position: absolute;
  top: -8px;
  right: -10px;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  background: #fbbf24;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 700;
  color: #1f2937;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
  transition: transform 0.2s;
}

.badge-pop {
  animation: badgePop 0.5s cubic-bezier(0.68, -0.55, 0.265, 1.55);
}

@keyframes badgePop {
  0% {
    transform: scale(1);
  }
  30% {
    transform: scale(1.4);
  }
  100% {
    transform: scale(1);
  }
}

/* Cart info */
.cart-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.2;
}

.cart-label {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.8);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.cart-subtotal {
  font-size: 16px;
  font-weight: 700;
  color: white;
}

/* Arrow icon */
.arrow-icon {
  color: rgba(255, 255, 255, 0.8);
  transition: transform 0.2s;
}

.floating-cart-btn:hover .arrow-icon {
  transform: translateX(3px);
}

/* Transition animations */
.cart-btn-enter-active {
  animation: slideUp 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.cart-btn-leave-active {
  animation: slideDown 0.3s cubic-bezier(0.4, 0, 0.2, 1) forwards;
}

@keyframes slideUp {
  0% {
    opacity: 0;
    transform: translateX(-50%) translateY(30px);
  }
  100% {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
}

@keyframes slideDown {
  0% {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateX(-50%) translateY(30px);
  }
}

/* Mobile adjustments */
@media (max-width: 480px) {
  .floating-cart-btn {
    bottom: 16px;
    padding: 10px 16px;
    gap: 10px;
  }

  .cart-subtotal {
    font-size: 14px;
  }
}
</style>
