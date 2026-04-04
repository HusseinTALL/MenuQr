<script setup lang="ts">
import { computed } from 'vue';
import { useTableSessionStore } from '@/stores/tableSessionStore';

const sessionStore = useTableSessionStore();

const props = defineProps<{
  compact?: boolean;
}>();

const emit = defineEmits<{
  (e: 'showParticipants'): void;
  (e: 'leaveSession'): void;
}>();

const connectedCount = computed(() => {
  return sessionStore.participants.filter(p => p.isConnected).length;
});

const sessionCode = computed(() => sessionStore.sessionCode);
const isHost = computed(() => sessionStore.isHost);
const myColor = computed(() => sessionStore.color);
</script>

<template>
  <div
    v-if="sessionStore.isSharedMode"
    class="table-session-banner"
    :class="{ 'banner-compact': compact }"
  >
    <!-- Session indicator -->
    <div class="banner-content">
      <!-- Left: Session info -->
      <div class="session-info">
        <div class="session-badge">
          <span class="badge-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </span>
          <span class="badge-text">Commande groupée</span>
        </div>

        <div class="session-code">
          Code: <strong>{{ sessionCode }}</strong>
        </div>
      </div>

      <!-- Center: Participants -->
      <button
        class="participants-button"
        @click="emit('showParticipants')"
      >
        <div class="participants-avatars">
          <div
            v-for="(participant, index) in sessionStore.participants.slice(0, 4)"
            :key="participant.participantId"
            class="avatar"
            :style="{
              backgroundColor: participant.color,
              zIndex: 4 - index,
              marginLeft: index > 0 ? '-8px' : '0'
            }"
          >
            {{ participant.displayName.charAt(0).toUpperCase() }}
          </div>
          <div
            v-if="sessionStore.participants.length > 4"
            class="avatar avatar-more"
            :style="{ marginLeft: '-8px' }"
          >
            +{{ sessionStore.participants.length - 4 }}
          </div>
        </div>
        <span class="participants-count">
          {{ connectedCount }} connecté{{ connectedCount > 1 ? 's' : '' }}
        </span>
      </button>

      <!-- Right: My indicator + Leave -->
      <div class="session-actions">
        <div
          class="my-indicator"
          :style="{ backgroundColor: myColor }"
        >
          <span v-if="isHost" class="host-crown">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
              <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5z"/>
            </svg>
          </span>
          Moi
        </div>

        <button
          class="leave-button"
          @click="emit('leaveSession')"
          title="Quitter la session"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      </div>
    </div>

    <!-- Connection status -->
    <div
      v-if="!sessionStore.isConnected"
      class="connection-status disconnected"
    >
      <span class="status-dot"></span>
      Reconnexion en cours...
    </div>
  </div>
</template>

<style scoped>
.table-session-banner {
  background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
  color: white;
  padding: 12px 16px;
  border-radius: 12px;
  margin-bottom: 16px;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
}

.banner-compact {
  padding: 8px 12px;
  border-radius: 8px;
  margin-bottom: 12px;
}

.banner-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.session-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.session-badge {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
}

.badge-icon {
  display: flex;
  align-items: center;
  opacity: 0.9;
}

.session-code {
  font-size: 11px;
  opacity: 0.85;
}

.session-code strong {
  font-family: monospace;
  letter-spacing: 1px;
  background: rgba(255, 255, 255, 0.2);
  padding: 2px 6px;
  border-radius: 4px;
}

.participants-button {
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(255, 255, 255, 0.15);
  border: none;
  padding: 6px 12px;
  border-radius: 20px;
  cursor: pointer;
  transition: background 0.2s;
}

.participants-button:hover {
  background: rgba(255, 255, 255, 0.25);
}

.participants-avatars {
  display: flex;
  align-items: center;
}

.avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  color: white;
  border: 2px solid rgba(255, 255, 255, 0.3);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}

.avatar-more {
  background: rgba(255, 255, 255, 0.3) !important;
  font-size: 10px;
}

.participants-count {
  color: white;
  font-size: 12px;
  font-weight: 500;
}

.session-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.my-indicator {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 600;
  color: white;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}

.host-crown {
  display: flex;
  color: #fbbf24;
}

.leave-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: rgba(255, 255, 255, 0.15);
  border: none;
  border-radius: 8px;
  color: white;
  cursor: pointer;
  transition: background 0.2s;
}

.leave-button:hover {
  background: rgba(239, 68, 68, 0.6);
}

.connection-status {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.2);
  font-size: 12px;
}

.connection-status.disconnected {
  color: #fbbf24;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #fbbf24;
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

/* Responsive */
@media (max-width: 480px) {
  .banner-content {
    flex-wrap: wrap;
  }

  .session-info {
    flex: 1;
  }

  .participants-button {
    order: 3;
    flex: 1;
    justify-content: center;
    margin-top: 8px;
  }
}
</style>
