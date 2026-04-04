<script setup lang="ts">
/**
 * Session Toast Notifications
 * Shows animated toast notifications for real-time session events
 */
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useTableSessionStore } from '@/stores/tableSessionStore';

const sessionStore = useTableSessionStore();

interface Toast {
  id: string;
  type: 'join' | 'leave' | 'cart_add' | 'cart_remove' | 'cart_update' | 'ready' | 'message' | 'info' | 'error';
  title: string;
  message?: string;
  icon?: string;
  color?: string;
  participantColor?: string;
  duration?: number;
}

const toasts = ref<Toast[]>([]);
const maxToasts = 4;

// Generate unique ID
const generateId = () => `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

// Add a toast
const addToast = (toast: Omit<Toast, 'id'>) => {
  const id = generateId();
  const newToast: Toast = {
    ...toast,
    id,
    duration: toast.duration || 3000,
  };

  // Add to beginning
  toasts.value.unshift(newToast);

  // Limit max toasts
  if (toasts.value.length > maxToasts) {
    toasts.value = toasts.value.slice(0, maxToasts);
  }

  // Auto remove
  setTimeout(() => {
    removeToast(id);
  }, newToast.duration);

  // Play sound if enabled
  if (sessionStore.soundEnabled) {
    playSound(toast.type);
  }
};

// Remove a toast
const removeToast = (id: string) => {
  const index = toasts.value.findIndex(t => t.id === id);
  if (index > -1) {
    toasts.value.splice(index, 1);
  }
};

// Play notification sound
const playSound = (type: Toast['type']) => {
  try {
    const audioContext = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    // Different sounds for different events
    const sounds: Record<Toast['type'], { freq: number; duration: number; type: OscillatorType }> = {
      join: { freq: 880, duration: 0.1, type: 'sine' },
      leave: { freq: 440, duration: 0.15, type: 'sine' },
      cart_add: { freq: 660, duration: 0.08, type: 'triangle' },
      cart_remove: { freq: 330, duration: 0.1, type: 'triangle' },
      cart_update: { freq: 550, duration: 0.06, type: 'triangle' },
      ready: { freq: 784, duration: 0.12, type: 'sine' },
      message: { freq: 698, duration: 0.1, type: 'sine' },
      info: { freq: 523, duration: 0.08, type: 'sine' },
      error: { freq: 220, duration: 0.2, type: 'sawtooth' },
    };

    const sound = sounds[type] || sounds.info;
    oscillator.frequency.setValueAtTime(sound.freq, audioContext.currentTime);
    oscillator.type = sound.type;
    gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + sound.duration);

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + sound.duration);
  } catch {
    // Audio not supported
  }
};

// Get icon for toast type
const getIcon = (type: Toast['type']): string => {
  const icons: Record<Toast['type'], string> = {
    join: '👋',
    leave: '👋',
    cart_add: '🛒',
    cart_remove: '🗑️',
    cart_update: '✏️',
    ready: '✅',
    message: '💬',
    info: 'ℹ️',
    error: '⚠️',
  };
  return icons[type] || 'ℹ️';
};

// Get color for toast type
const getColor = (type: Toast['type']): string => {
  const colors: Record<Toast['type'], string> = {
    join: '#10b981',
    leave: '#f59e0b',
    cart_add: '#6366f1',
    cart_remove: '#ef4444',
    cart_update: '#8b5cf6',
    ready: '#10b981',
    message: '#3b82f6',
    info: '#6b7280',
    error: '#ef4444',
  };
  return colors[type] || '#6b7280';
};

// Expose addToast for parent components
defineExpose({ addToast });

// Watch for participant events
watch(() => sessionStore.participants.length, (newLen, oldLen) => {
  if (newLen > oldLen) {
    // Someone joined - handled by event
  } else if (newLen < oldLen) {
    // Someone left - handled by event
  }
});

// Watch for cart changes
const prevCartLength = ref(sessionStore.sharedCart.length);
watch(() => sessionStore.sharedCart.length, (newLen) => {
  // Cart length changed - specific handling in event handlers
  prevCartLength.value = newLen;
});

// Watch for quick messages
watch(() => sessionStore.recentMessages, (messages) => {
  if (messages.length > 0) {
    const latestMessage = messages[0];
    if (latestMessage.participantId !== sessionStore.participantId) {
      const participant = sessionStore.participants.find(p => p.participantId === latestMessage.participantId);
      addToast({
        type: 'message',
        title: participant?.displayName || 'Quelqu\'un',
        message: getMessageLabel(latestMessage.type),
        participantColor: participant?.color,
      });
    }
  }
}, { deep: true });

// Get message label
const getMessageLabel = (type: string): string => {
  const labels: Record<string, string> = {
    wave: '👋 Salut !',
    ready: '✅ Je suis prêt !',
    wait: '⏳ Attendez-moi',
    add_more: '➕ J\'ajoute encore',
    question: '❓ J\'ai une question',
    thumbs_up: '👍 OK !',
  };
  return labels[type] || type;
};

// Event handlers - these will be called from parent
const handleParticipantJoined = (name: string, color: string) => {
  addToast({
    type: 'join',
    title: `${name} a rejoint`,
    message: 'Nouvelle personne à la table',
    participantColor: color,
  });
};

const handleParticipantLeft = (name: string, color: string) => {
  addToast({
    type: 'leave',
    title: `${name} est parti(e)`,
    participantColor: color,
  });
};

const handleCartItemAdded = (dishName: string, participantName: string, color: string) => {
  if (participantName !== sessionStore.displayName) {
    addToast({
      type: 'cart_add',
      title: participantName,
      message: `a ajouté ${dishName}`,
      participantColor: color,
    });
  }
};

const handleCartItemRemoved = (dishName: string, participantName: string, color: string) => {
  if (participantName !== sessionStore.displayName) {
    addToast({
      type: 'cart_remove',
      title: participantName,
      message: `a retiré ${dishName}`,
      participantColor: color,
    });
  }
};

const handleParticipantReady = (name: string, isReady: boolean, color: string) => {
  if (name !== sessionStore.displayName) {
    addToast({
      type: 'ready',
      title: name,
      message: isReady ? 'est prêt(e) à commander' : 'n\'est plus prêt(e)',
      participantColor: color,
    });
  }
};

// Expose handlers
defineExpose({
  addToast,
  handleParticipantJoined,
  handleParticipantLeft,
  handleCartItemAdded,
  handleCartItemRemoved,
  handleParticipantReady,
});
</script>

<template>
  <Teleport to="body">
    <div class="toast-container">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="toast"
          :style="{ '--toast-color': toast.participantColor || getColor(toast.type) }"
          @click="removeToast(toast.id)"
        >
          <div class="toast-indicator"></div>
          <div class="toast-icon">
            {{ toast.icon || getIcon(toast.type) }}
          </div>
          <div class="toast-content">
            <span class="toast-title">{{ toast.title }}</span>
            <span v-if="toast.message" class="toast-message">{{ toast.message }}</span>
          </div>
          <button class="toast-close" @click.stop="removeToast(toast.id)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-container {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: calc(100vw - 32px);
  width: 360px;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: white;
  border-radius: 12px;
  box-shadow:
    0 4px 12px rgba(0, 0, 0, 0.1),
    0 0 0 1px rgba(0, 0, 0, 0.05);
  pointer-events: auto;
  cursor: pointer;
  overflow: hidden;
  position: relative;
}

.toast-indicator {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: var(--toast-color, #6366f1);
}

.toast-icon {
  font-size: 20px;
  flex-shrink: 0;
}

.toast-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.toast-title {
  font-size: 14px;
  font-weight: 600;
  color: #111827;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.toast-message {
  font-size: 13px;
  color: #6b7280;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.toast-close {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: #9ca3af;
  cursor: pointer;
  transition: all 0.2s;
}

.toast-close:hover {
  background: #f3f4f6;
  color: #374151;
}

/* Animations */
.toast-enter-active {
  animation: toastIn 0.3s ease-out;
}

.toast-leave-active {
  animation: toastOut 0.2s ease-in forwards;
}

.toast-move {
  transition: transform 0.3s ease;
}

@keyframes toastIn {
  0% {
    opacity: 0;
    transform: translateY(-20px) scale(0.95);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes toastOut {
  0% {
    opacity: 1;
    transform: translateX(0);
  }
  100% {
    opacity: 0;
    transform: translateX(100%);
  }
}

/* Mobile */
@media (max-width: 480px) {
  .toast-container {
    width: calc(100vw - 24px);
    top: 12px;
  }

  .toast {
    padding: 10px 14px;
  }
}
</style>
