<script setup lang="ts">
/**
 * Activity Indicator Component
 * Shows real-time activity of other participants (adding, browsing, typing)
 */
import { computed, ref, watch, onMounted, onUnmounted } from 'vue';
import { useTableSessionStore } from '@/stores/tableSessionStore';

const sessionStore = useTableSessionStore();

// Visibility state
const isVisible = ref(false);

// Get activity text from store getter
const activityText = computed(() => sessionStore.activityText);

// Get active indicators for avatars
const activeIndicators = computed(() => sessionStore.activeIndicators);

// Get participant info
const getParticipant = (participantId: string) => {
  return sessionStore.participants.find((p) => p.participantId === participantId);
};

// Watch activity and show/hide
watch(activityText, (newVal) => {
  isVisible.value = !!newVal;
});

// Cleanup interval
let cleanupInterval: ReturnType<typeof setInterval>;

onMounted(() => {
  // Periodically clean up old indicators
  cleanupInterval = setInterval(() => {
    sessionStore.cleanupActivityIndicators();
  }, 2000);
});

onUnmounted(() => {
  clearInterval(cleanupInterval);
});
</script>

<template>
  <Transition name="activity">
    <div v-if="isVisible && activityText" class="activity-indicator">
      <!-- Animated dots -->
      <div class="activity-avatars">
        <div
          v-for="indicator in activeIndicators.slice(0, 3)"
          :key="indicator.participantId"
          class="mini-avatar"
          :style="{ backgroundColor: getParticipant(indicator.participantId)?.color || '#9ca3af' }"
        >
          {{ getParticipant(indicator.participantId)?.displayName?.charAt(0).toUpperCase() || '?' }}
        </div>
      </div>

      <!-- Activity text -->
      <span class="activity-text">{{ activityText }}</span>

      <!-- Typing animation -->
      <div class="typing-dots">
        <span class="dot"></span>
        <span class="dot"></span>
        <span class="dot"></span>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.activity-indicator {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
  border-radius: 20px;
  border: 1px solid #bae6fd;
  font-size: 13px;
  color: #0369a1;
  white-space: nowrap;
  overflow: hidden;
}

/* Avatar stack */
.activity-avatars {
  display: flex;
  margin-right: 2px;
}

.mini-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 600;
  color: white;
  border: 2px solid white;
  margin-left: -8px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
}

.mini-avatar:first-child {
  margin-left: 0;
}

/* Activity text */
.activity-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Typing dots animation */
.typing-dots {
  display: flex;
  gap: 3px;
  padding-left: 4px;
}

.typing-dots .dot {
  width: 5px;
  height: 5px;
  background: #0ea5e9;
  border-radius: 50%;
  animation: bounce 1.4s ease-in-out infinite both;
}

.typing-dots .dot:nth-child(1) {
  animation-delay: 0s;
}

.typing-dots .dot:nth-child(2) {
  animation-delay: 0.16s;
}

.typing-dots .dot:nth-child(3) {
  animation-delay: 0.32s;
}

@keyframes bounce {
  0%, 80%, 100% {
    transform: translateY(0);
  }
  40% {
    transform: translateY(-6px);
  }
}

/* Transition */
.activity-enter-active {
  animation: slideIn 0.3s ease-out;
}

.activity-leave-active {
  animation: slideOut 0.2s ease-in forwards;
}

@keyframes slideIn {
  0% {
    opacity: 0;
    transform: translateY(-10px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes slideOut {
  0% {
    opacity: 1;
    transform: translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateY(-10px);
  }
}
</style>
