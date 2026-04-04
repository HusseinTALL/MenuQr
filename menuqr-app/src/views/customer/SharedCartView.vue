<script setup lang="ts">
/**
 * Shared Cart View (Page wrapper)
 * Full-page view for the shared table session cart
 */
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useTableSessionStore } from '@/stores/tableSessionStore';
import SharedCartComponent from '@/components/tableSession/SharedCartView.vue';

const route = useRoute();
const router = useRouter();
const sessionStore = useTableSessionStore();

const restaurantSlug = computed(() => route.params.restaurantSlug as string);
const tableNumber = computed(() => route.params.tableNumber as string);

// Navigate to checkout
const handleCheckout = () => {
  if (!sessionStore.sessionCode) {
    console.error('No session code available');
    return;
  }

  router.push({
    name: 'shared-checkout',
    params: { sessionCode: sessionStore.sessionCode },
  });
};

// Navigate back to menu
const handleContinueShopping = () => {
  router.push({
    name: 'TableMenu',
    params: {
      slug: restaurantSlug.value,
      tableNumber: tableNumber.value,
    },
  });
};

// Go back
const goBack = () => {
  router.back();
};

// Ensure we have a session on mount
onMounted(() => {
  if (!sessionStore.isSharedMode || !sessionStore.sessionCode) {
    // Redirect to menu if no session
    router.replace({
      name: 'TableMenu',
      params: {
        slug: restaurantSlug.value,
        tableNumber: tableNumber.value,
      },
    });
  }
});
</script>

<template>
  <div class="shared-cart-page">
    <!-- Header -->
    <header class="page-header">
      <button class="back-btn" @click="goBack">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
      </button>
      <div class="header-info">
        <span class="session-code" v-if="sessionStore.sessionCode">
          Code: {{ sessionStore.sessionCode }}
        </span>
        <span class="participant-count">
          {{ sessionStore.participants.length }} participant{{ sessionStore.participants.length > 1 ? 's' : '' }}
        </span>
      </div>
    </header>

    <!-- Shared Cart Component -->
    <div class="cart-wrapper">
      <SharedCartComponent
        @checkout="handleCheckout"
        @continue-shopping="handleContinueShopping"
      />
    </div>
  </div>
</template>

<style scoped>
.shared-cart-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f9fafb;
}

.page-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: white;
  border-bottom: 1px solid #e5e7eb;
  position: sticky;
  top: 0;
  z-index: 10;
}

.back-btn {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f3f4f6;
  border: none;
  border-radius: 10px;
  color: #374151;
  cursor: pointer;
  transition: all 0.2s;
}

.back-btn:hover {
  background: #e5e7eb;
}

.header-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.session-code {
  font-size: 14px;
  font-weight: 700;
  color: #4f46e5;
  font-family: monospace;
}

.participant-count {
  font-size: 12px;
  color: #6b7280;
}

.cart-wrapper {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* Make child component fill the wrapper */
.cart-wrapper :deep(.shared-cart-view) {
  flex: 1;
  display: flex;
  flex-direction: column;
}
</style>
