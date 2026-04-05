<script setup lang="ts">
import { computed } from 'vue';
import { useTableSessionStore } from '@/stores/tableSessionStore';
import type { Participant } from '@/types/tableSession';

const sessionStore = useTableSessionStore();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const sortedParticipants = computed(() => {
  // Sort: host first, then connected, then by join time
  return [...sessionStore.participants].sort((a, b) => {
    if (a.isHost !== b.isHost) { return a.isHost ? -1 : 1; }
    if (a.isConnected !== b.isConnected) { return a.isConnected ? -1 : 1; }
    return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
  });
});

const getParticipantSubtotal = (participant: Participant): number => {
  return sessionStore.sharedCart
    .filter(item => item.participantId === participant.participantId)
    .reduce((sum, item) => sum + item.totalPrice, 0);
};

const getParticipantItemCount = (participant: Participant): number => {
  return sessionStore.sharedCart
    .filter(item => item.participantId === participant.participantId)
    .reduce((sum, item) => sum + item.quantity, 0);
};

const isMe = (participant: Participant): boolean => {
  return participant.participantId === sessionStore.participantId;
};

const formatPrice = (price: number): string => {
  return price.toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'XOF',
    minimumFractionDigits: 0,
  });
};
</script>

<template>
  <div class="participants-modal-overlay" @click.self="emit('close')">
    <div class="participants-modal">
      <!-- Header -->
      <div class="modal-header">
        <h3>Participants</h3>
        <button class="close-button" @click="emit('close')">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <!-- Session code -->
      <div class="session-code-section">
        <span class="label">Code de la table</span>
        <span class="code">{{ sessionStore.sessionCode }}</span>
      </div>

      <!-- Participants list -->
      <div class="participants-list">
        <div
          v-for="participant in sortedParticipants"
          :key="participant.participantId"
          class="participant-card"
          :class="{
            'is-me': isMe(participant),
            'is-disconnected': !participant.isConnected
          }"
        >
          <!-- Avatar -->
          <div
            class="participant-avatar"
            :style="{ backgroundColor: participant.color }"
          >
            {{ participant.displayName.charAt(0).toUpperCase() }}
            <span v-if="participant.isHost" class="host-badge">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5z"/>
              </svg>
            </span>
          </div>

          <!-- Info -->
          <div class="participant-info">
            <div class="participant-name">
              {{ participant.displayName }}
              <span v-if="isMe(participant)" class="me-badge">Moi</span>
              <span v-if="participant.isHost" class="role-badge">Hôte</span>
            </div>
            <div class="participant-stats">
              <span v-if="getParticipantItemCount(participant) > 0">
                {{ getParticipantItemCount(participant) }} article{{ getParticipantItemCount(participant) > 1 ? 's' : '' }}
                · {{ formatPrice(getParticipantSubtotal(participant)) }}
              </span>
              <span v-else class="no-items">Aucun article</span>
            </div>
          </div>

          <!-- Status -->
          <div class="participant-status">
            <span
              class="status-dot"
              :class="participant.isConnected ? 'connected' : 'disconnected'"
            ></span>
          </div>
        </div>
      </div>

      <!-- Summary -->
      <div class="summary-section">
        <div class="summary-row">
          <span>Total panier</span>
          <strong>{{ formatPrice(sessionStore.cartSubtotal) }}</strong>
        </div>
        <div class="summary-row small">
          <span>{{ sessionStore.sharedCart.length }} articles au total</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.participants-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}

.participants-modal {
  background: white;
  border-radius: 16px;
  width: 100%;
  max-width: 400px;
  max-height: 80vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.2);
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid #e5e7eb;
}

.modal-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: #111827;
}

.close-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: #f3f4f6;
  border: none;
  border-radius: 8px;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.2s;
}

.close-button:hover {
  background: #e5e7eb;
  color: #374151;
}

.session-code-section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  background: #f9fafb;
  border-bottom: 1px solid #e5e7eb;
}

.session-code-section .label {
  font-size: 13px;
  color: #6b7280;
}

.session-code-section .code {
  font-family: monospace;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #4f46e5;
  background: white;
  padding: 4px 12px;
  border-radius: 6px;
  border: 1px solid #e5e7eb;
}

.participants-list {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}

.participant-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 12px;
  margin-bottom: 8px;
  background: #f9fafb;
  transition: all 0.2s;
}

.participant-card:last-child {
  margin-bottom: 0;
}

.participant-card.is-me {
  background: linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%);
  border: 1px solid #c7d2fe;
}

.participant-card.is-disconnected {
  opacity: 0.6;
}

.participant-avatar {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 600;
  color: white;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  flex-shrink: 0;
}

.host-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  width: 18px;
  height: 18px;
  background: #fbbf24;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid white;
}

.participant-info {
  flex: 1;
  min-width: 0;
}

.participant-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: #111827;
}

.me-badge {
  font-size: 10px;
  font-weight: 600;
  color: #4f46e5;
  background: #e0e7ff;
  padding: 2px 6px;
  border-radius: 4px;
}

.role-badge {
  font-size: 10px;
  font-weight: 500;
  color: #92400e;
  background: #fef3c7;
  padding: 2px 6px;
  border-radius: 4px;
}

.participant-stats {
  font-size: 12px;
  color: #6b7280;
  margin-top: 2px;
}

.no-items {
  font-style: italic;
  color: #9ca3af;
}

.participant-status {
  flex-shrink: 0;
}

.status-dot {
  display: block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.status-dot.connected {
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2);
}

.status-dot.disconnected {
  background: #9ca3af;
}

.summary-section {
  padding: 16px 20px;
  border-top: 1px solid #e5e7eb;
  background: #f9fafb;
}

.summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  color: #374151;
}

.summary-row strong {
  font-size: 18px;
  color: #111827;
}

.summary-row.small {
  font-size: 12px;
  color: #6b7280;
  margin-top: 4px;
}
</style>
