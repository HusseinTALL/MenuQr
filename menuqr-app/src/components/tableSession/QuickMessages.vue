<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useTableSessionStore } from '@/stores/tableSessionStore';
import { useTableSession } from '@/composables/useTableSession';
import type { QuickMessageType, QuickMessageEvent } from '@/types/tableSession';

const sessionStore = useTableSessionStore();
const { sendQuickMessage } = useTableSession();

// UI state
const isExpanded = ref(false);
const showToast = ref(false);
const toastMessage = ref<QuickMessageEvent | null>(null);
let toastTimeout: ReturnType<typeof setTimeout> | null = null;

// Quick message options
const messageOptions: Array<{ type: QuickMessageType; icon: string; label: string }> = [
  { type: 'wave', icon: '👋', label: 'Salut !' },
  { type: 'ready', icon: '✅', label: 'Prêt !' },
  { type: 'wait', icon: '⏳', label: 'Attendez' },
  { type: 'add_more', icon: '➕', label: 'J\'ajoute' },
  { type: 'question', icon: '❓', label: 'Question' },
  { type: 'thumbs_up', icon: '👍', label: 'OK !' },
];

// Get last unread message for toast
const lastMessage = computed(() => {
  return sessionStore.recentMessages[sessionStore.recentMessages.length - 1] || null;
});

// Watch for new messages
let lastMessageId = '';
const checkNewMessage = () => {
  const msg = lastMessage.value;
  if (msg && msg.messageId !== lastMessageId && msg.participantId !== sessionStore.participantId) {
    lastMessageId = msg.messageId;
    showMessageToast(msg);
  }
};

// Show toast for incoming message
const showMessageToast = (message: QuickMessageEvent) => {
  toastMessage.value = message;
  showToast.value = true;

  if (toastTimeout) {
    clearTimeout(toastTimeout);
  }

  toastTimeout = setTimeout(() => {
    showToast.value = false;
    toastMessage.value = null;
  }, 3000);
};

// Get message icon by type
const getMessageIcon = (type: QuickMessageType): string => {
  const option = messageOptions.find(o => o.type === type);
  return option?.icon || '💬';
};

// Get message label by type
const getMessageLabel = (type: QuickMessageType): string => {
  const option = messageOptions.find(o => o.type === type);
  return option?.label || 'Message';
};

// Handle send message
const handleSend = async (type: QuickMessageType) => {
  try {
    await sendQuickMessage(type);
    isExpanded.value = false;
  } catch (error) {
    console.error('Failed to send message:', error);
  }
};

// Get participant color
const getParticipantColor = (participantId: string): string => {
  const participant = sessionStore.participants.find(p => p.participantId === participantId);
  return participant?.color || '#9ca3af';
};

// Get participant name
const getParticipantName = (participantId: string): string => {
  const participant = sessionStore.participants.find(p => p.participantId === participantId);
  return participant?.displayName || 'Inconnu';
};

// Watch for new messages periodically
let watchInterval: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
  watchInterval = setInterval(checkNewMessage, 500);
});

onUnmounted(() => {
  if (watchInterval) {
    clearInterval(watchInterval);
  }
  if (toastTimeout) {
    clearTimeout(toastTimeout);
  }
});
</script>

<template>
  <div class="quick-messages">
    <!-- Toggle button -->
    <button
      class="toggle-btn"
      :class="{ expanded: isExpanded }"
      @click="isExpanded = !isExpanded"
    >
      <span class="icon">💬</span>
      <span class="label" v-if="!isExpanded">Message</span>
      <svg
        v-if="isExpanded"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>

    <!-- Message options -->
    <Transition name="slide">
      <div v-if="isExpanded" class="options-container">
        <button
          v-for="option in messageOptions"
          :key="option.type"
          class="option-btn"
          @click="handleSend(option.type)"
        >
          <span class="option-icon">{{ option.icon }}</span>
          <span class="option-label">{{ option.label }}</span>
        </button>
      </div>
    </Transition>

    <!-- Toast notification for incoming messages -->
    <Transition name="toast">
      <div
        v-if="showToast && toastMessage"
        class="message-toast"
        @click="showToast = false"
      >
        <div
          class="toast-avatar"
          :style="{ backgroundColor: getParticipantColor(toastMessage.participantId) }"
        >
          {{ getParticipantName(toastMessage.participantId).charAt(0).toUpperCase() }}
        </div>
        <div class="toast-content">
          <span class="toast-name">{{ getParticipantName(toastMessage.participantId) }}</span>
          <span class="toast-message">
            {{ getMessageIcon(toastMessage.messageType) }}
            {{ getMessageLabel(toastMessage.messageType) }}
            <span v-if="toastMessage.customText">: {{ toastMessage.customText }}</span>
          </span>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.quick-messages {
  position: fixed;
  bottom: 100px;
  right: 16px;
  z-index: 100;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.toggle-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
  border: none;
  border-radius: 24px;
  color: white;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.4);
  transition: all 0.2s;
}

.toggle-btn:hover {
  transform: scale(1.05);
  box-shadow: 0 6px 16px rgba(79, 70, 229, 0.5);
}

.toggle-btn.expanded {
  padding: 10px;
  border-radius: 50%;
}

.toggle-btn .icon {
  font-size: 18px;
}

.options-container {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  background: white;
  border-radius: 16px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  min-width: 140px;
}

.option-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: #f9fafb;
  border: none;
  border-radius: 10px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.option-btn:hover {
  background: #e5e7eb;
  transform: translateX(-4px);
}

.option-icon {
  font-size: 18px;
}

.option-label {
  color: #374151;
  font-weight: 500;
}

/* Toast notification */
.message-toast {
  position: fixed;
  top: 80px;
  right: 16px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  cursor: pointer;
  max-width: 280px;
  z-index: 1100;
}

.toast-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  color: white;
  flex-shrink: 0;
}

.toast-content {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.toast-name {
  font-size: 12px;
  font-weight: 600;
  color: #111827;
}

.toast-message {
  font-size: 14px;
  color: #6b7280;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Animations */
.slide-enter-active,
.slide-leave-active {
  transition: all 0.3s ease;
}

.slide-enter-from,
.slide-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.95);
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease;
}

.toast-enter-from {
  opacity: 0;
  transform: translateX(100%);
}

.toast-leave-to {
  opacity: 0;
  transform: translateY(-20px);
}

/* Mobile responsive */
@media (max-width: 480px) {
  .quick-messages {
    bottom: 140px;
    right: 12px;
  }

  .message-toast {
    right: 12px;
    left: 12px;
    max-width: none;
  }
}
</style>
