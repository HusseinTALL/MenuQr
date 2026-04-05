<script setup lang="ts">
/**
 * Connection Status Indicator
 * Shows WebSocket connection status with reconnection feedback
 */
import { computed, ref, watch } from 'vue';
import { useTableSessionStore } from '@/stores/tableSessionStore';

const sessionStore = useTableSessionStore();

// Expanded state for showing details
const expanded = ref(false);

// Connection status
const isConnected = computed(() => sessionStore.isConnected);
const reconnectAttempts = computed(() => sessionStore.reconnectAttempts);

// Status text
const statusText = computed(() => {
  if (isConnected.value) {
    return 'Connecté';
  }
  if (reconnectAttempts.value > 0) {
    return `Reconnexion... (${reconnectAttempts.value})`;
  }
  return 'Déconnecté';
});

// Status class
const statusClass = computed(() => {
  if (isConnected.value) { return 'connected'; }
  if (reconnectAttempts.value > 0) { return 'reconnecting'; }
  return 'disconnected';
});

// Pulse animation when reconnecting
const isPulsing = computed(() => reconnectAttempts.value > 0 && !isConnected.value);

// Toggle expanded view
const toggleExpanded = () => {
  expanded.value = !expanded.value;
};

// Watch for connection changes to show briefly
watch(isConnected, (newVal, oldVal) => {
  if (newVal && !oldVal) {
    // Just connected - show briefly
    expanded.value = true;
    setTimeout(() => {
      expanded.value = false;
    }, 2000);
  }
});
</script>

<template>
  <div
    class="connection-status"
    :class="[statusClass, { expanded, pulsing: isPulsing }]"
    @click="toggleExpanded"
  >
    <!-- Indicator dot -->
    <div class="status-dot">
      <span class="dot-inner"></span>
      <span v-if="isPulsing" class="dot-pulse"></span>
    </div>

    <!-- Status text (shown when expanded) -->
    <Transition name="fade-slide">
      <span v-if="expanded" class="status-text">
        {{ statusText }}
      </span>
    </Transition>

    <!-- Sound toggle (shown when expanded) -->
    <Transition name="fade">
      <button
        v-if="expanded && isConnected"
        class="sound-toggle"
        :class="{ muted: !sessionStore.soundEnabled }"
        @click.stop="sessionStore.toggleSound()"
        :title="sessionStore.soundEnabled ? 'Désactiver les sons' : 'Activer les sons'"
      >
        <svg v-if="sessionStore.soundEnabled" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </svg>
        <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <line x1="23" y1="9" x2="17" y2="15" />
          <line x1="17" y1="9" x2="23" y2="15" />
        </svg>
      </button>
    </Transition>
  </div>
</template>

<style scoped>
.connection-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: white;
  border-radius: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  cursor: pointer;
  transition: all 0.3s ease;
  user-select: none;
}

.connection-status:not(.expanded) {
  padding: 6px;
}

.connection-status:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

/* Status dot */
.status-dot {
  position: relative;
  width: 10px;
  height: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dot-inner {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  transition: background-color 0.3s;
}

.dot-pulse {
  position: absolute;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  animation: pulse 1.5s ease-out infinite;
}

/* Connected state */
.connected .dot-inner {
  background: #10b981;
}

.connected .dot-pulse {
  background: rgba(16, 185, 129, 0.4);
}

/* Disconnected state */
.disconnected .dot-inner {
  background: #ef4444;
}

.disconnected .dot-pulse {
  background: rgba(239, 68, 68, 0.4);
}

/* Reconnecting state */
.reconnecting .dot-inner {
  background: #f59e0b;
}

.reconnecting .dot-pulse {
  background: rgba(245, 158, 11, 0.4);
}

/* Pulse animation */
@keyframes pulse {
  0% {
    transform: scale(1);
    opacity: 0.8;
  }
  100% {
    transform: scale(2.5);
    opacity: 0;
  }
}

/* Status text */
.status-text {
  font-size: 12px;
  font-weight: 500;
  color: #374151;
  white-space: nowrap;
}

/* Sound toggle */
.sound-toggle {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f3f4f6;
  border: none;
  border-radius: 50%;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.2s;
}

.sound-toggle:hover {
  background: #e5e7eb;
  color: #374151;
}

.sound-toggle.muted {
  color: #9ca3af;
}

/* Animations */
.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: all 0.2s ease;
}

.fade-slide-enter-from,
.fade-slide-leave-to {
  opacity: 0;
  transform: translateX(-10px);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
