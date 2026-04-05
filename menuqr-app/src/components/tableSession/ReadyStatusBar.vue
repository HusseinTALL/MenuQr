<script setup lang="ts">
import { computed } from 'vue';
import { useTableSessionStore } from '@/stores/tableSessionStore';

const sessionStore = useTableSessionStore();

const emit = defineEmits<{
  (e: 'toggleReady'): void;
}>();

const connectedParticipants = computed(() => {
  return sessionStore.participants.filter(p => p.isConnected);
});

const readyParticipants = computed(() => {
  return connectedParticipants.value.filter(p => p.isReady);
});

const readyCount = computed(() => readyParticipants.value.length);
const totalCount = computed(() => connectedParticipants.value.length);
const allReady = computed(() => readyCount.value === totalCount.value && totalCount.value > 0);

const myParticipant = computed(() => {
  return sessionStore.participants.find(p => p.participantId === sessionStore.participantId);
});

const isReady = computed(() => myParticipant.value?.isReady ?? false);

const progressPercent = computed(() => {
  if (totalCount.value === 0) { return 0; }
  return (readyCount.value / totalCount.value) * 100;
});
</script>

<template>
  <div class="ready-status-bar" :class="{ 'all-ready': allReady }">
    <!-- Progress indicator -->
    <div class="progress-section">
      <div class="progress-bar">
        <div
          class="progress-fill"
          :style="{ width: `${progressPercent}%` }"
          :class="{ complete: allReady }"
        ></div>
      </div>
      <span class="progress-text">
        {{ readyCount }}/{{ totalCount }} prêt{{ readyCount > 1 ? 's' : '' }}
      </span>
    </div>

    <!-- Participant ready indicators -->
    <div class="participants-ready">
      <div
        v-for="participant in connectedParticipants"
        :key="participant.participantId"
        class="participant-dot"
        :class="{ ready: participant.isReady }"
        :style="{
          backgroundColor: participant.isReady ? participant.color : 'transparent',
          borderColor: participant.color
        }"
        :title="participant.displayName + (participant.isReady ? ' (Prêt)' : '')"
      >
        <svg
          v-if="participant.isReady"
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          stroke-width="3"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
    </div>

    <!-- Toggle button -->
    <button
      class="ready-toggle"
      :class="{ active: isReady }"
      @click="emit('toggleReady')"
    >
      <svg
        v-if="!isReady"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <circle cx="12" cy="12" r="10" />
      </svg>
      <svg
        v-else
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
      <span>{{ isReady ? 'Prêt !' : 'Je suis prêt' }}</span>
    </button>

    <!-- All ready message -->
    <div v-if="allReady" class="all-ready-message">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
      <span>Tout le monde est prêt !</span>
    </div>
  </div>
</template>

<style scoped>
.ready-status-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  background: white;
  border-bottom: 1px solid #e5e7eb;
}

.ready-status-bar.all-ready {
  background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
  border-bottom-color: #a7f3d0;
}

.progress-section {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.progress-bar {
  width: 60px;
  height: 6px;
  background: #e5e7eb;
  border-radius: 3px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #4f46e5, #7c3aed);
  border-radius: 3px;
  transition: width 0.3s ease;
}

.progress-fill.complete {
  background: linear-gradient(90deg, #10b981, #059669);
}

.progress-text {
  font-size: 12px;
  font-weight: 600;
  color: #6b7280;
  white-space: nowrap;
}

.participants-ready {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
}

.participant-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.participant-dot.ready {
  transform: scale(1.1);
}

.ready-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: #f3f4f6;
  border: none;
  border-radius: 16px;
  font-size: 12px;
  font-weight: 600;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.ready-toggle:hover {
  background: #e5e7eb;
}

.ready-toggle.active {
  background: linear-gradient(135deg, #10b981 0%, #059669 100%);
  color: white;
}

.all-ready-message {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: #10b981;
  color: white;
  font-size: 12px;
  font-weight: 600;
  border-radius: 12px;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.8; }
}

/* Responsive */
@media (max-width: 480px) {
  .ready-status-bar {
    flex-wrap: wrap;
    gap: 8px;
  }

  .progress-section {
    order: 2;
  }

  .participants-ready {
    order: 1;
    flex: none;
  }

  .ready-toggle {
    order: 3;
    flex: 1;
    justify-content: center;
  }

  .all-ready-message {
    order: 4;
    flex: 1;
    justify-content: center;
  }
}
</style>
