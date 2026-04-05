<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { message, Modal } from 'ant-design-vue';
import { KeyOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons-vue';
import api, { type DelegationRequest } from '@/services/api';
import { usePermissions } from '@/composables/usePermissions';
import { useAdminDelegationEvents } from '@/composables/useSocket';

const { can } = usePermissions();

// Only visible to users who can approve delegations
const canApproveDelegations = computed(() => can('staff:update') || can('staff:read'));

const drawerVisible = ref(false);
const pendingRequests = ref<DelegationRequest[]>([]);
const adminNotes = ref<Record<string, string>>({});
const loadingIds = ref<Set<string>>(new Set());
const rejectionReasons = ref<Record<string, string>>({});

const { onRequest, onUsed } = useAdminDelegationEvents();

// Fetch pending delegation requests
const fetchPending = async () => {
  if (!canApproveDelegations.value) { return; }
  try {
    const res = await api.delegation.getPending();
    if (res.success && res.data) {
      pendingRequests.value = res.data;
    }
  } catch {
    // Silently ignore — may not have access
  }
};

// Listen for new incoming requests via socket
const removeOnRequest = onRequest((data) => {
  message.info({
    content: `${data.requestedBy} demande une autorisation : ${data.permission}`,
    key: `delegation-request-${data.delegationId}`,
    duration: 8,
    onClick: () => {
      drawerVisible.value = true;
      fetchPending();
    },
  });
  // Refresh the list
  fetchPending();
});

// Listen for usage confirmations
const removeOnUsed = onUsed((data) => {
  message.success(`Action confirmée : ${data.action} par ${data.executedBy}`);
});

const approve = async (req: DelegationRequest) => {
  loadingIds.value.add(req._id);
  try {
    await api.delegation.approve(req._id, adminNotes.value[req._id]);
    pendingRequests.value = pendingRequests.value.filter(r => r._id !== req._id);
    message.success(`Autorisation accordée à ${req.requestedByName}`);
  } catch {
    message.error('Impossible d\'approuver la demande');
  } finally {
    loadingIds.value.delete(req._id);
  }
};

const reject = (req: DelegationRequest) => {
  Modal.confirm({
    title: 'Refuser la demande',
    content: `Êtes-vous sûr de vouloir refuser la demande de ${req.requestedByName} ?`,
    okText: 'Refuser',
    okType: 'danger',
    cancelText: 'Annuler',
    onOk: async () => {
      loadingIds.value.add(req._id);
      try {
        await api.delegation.reject(req._id, rejectionReasons.value[req._id]);
        pendingRequests.value = pendingRequests.value.filter(r => r._id !== req._id);
        message.success('Demande refusée');
      } catch {
        message.error('Impossible de refuser la demande');
      } finally {
        loadingIds.value.delete(req._id);
      }
    },
  });
};

const openDrawer = () => {
  drawerVisible.value = true;
  fetchPending();
};

const permissionLabel = (permission: string): string => {
  const labels: Record<string, string> = {
    'orders:delete': 'Supprimer commande',
    'orders:create': 'Créer commande',
    'orders:update_status': 'Modifier statut commande',
    'dishes:delete': 'Supprimer plat',
    'dishes:create': 'Créer plat',
    'dishes:update': 'Modifier plat',
    'categories:delete': 'Supprimer catégorie',
    'staff:delete': 'Supprimer membre',
    'tables:delete': 'Supprimer table',
    'reservations:delete': 'Supprimer réservation',
  };
  return labels[permission] ?? permission;
};

const timeRemaining = (expiresAt: string): string => {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) { return 'Expirée'; }
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  return `${mins}m ${secs}s`;
};

// Refresh time remaining every second
let ticker: ReturnType<typeof setInterval>;
const tick = ref(0);

onMounted(() => {
  fetchPending();
  ticker = setInterval(() => { tick.value++; }, 1000);
});

onUnmounted(() => {
  clearInterval(ticker);
  removeOnRequest();
  removeOnUsed();
});
</script>

<template>
  <div v-if="canApproveDelegations" class="delegation-panel">
    <a-badge :count="pendingRequests.length" :overflow-count="9">
      <a-button
        class="delegation-btn"
        :type="pendingRequests.length > 0 ? 'primary' : 'default'"
        shape="circle"
        @click="openDrawer"
        title="Demandes d'autorisation"
      >
        <template #icon><KeyOutlined /></template>
      </a-button>
    </a-badge>

    <a-drawer
      v-model:open="drawerVisible"
      title="Demandes d'autorisation"
      :width="400"
      placement="right"
    >
      <template #extra>
        <a-button size="small" @click="fetchPending">Actualiser</a-button>
      </template>

      <div v-if="pendingRequests.length === 0" class="empty-state">
        <KeyOutlined class="empty-icon" />
        <p>Aucune demande en attente</p>
      </div>

      <div
        v-for="req in pendingRequests"
        :key="req._id"
        class="delegation-card"
      >
        <div class="card-header">
          <a-avatar size="small" class="avatar">
            {{ req.requestedByName.charAt(0).toUpperCase() }}
          </a-avatar>
          <strong class="requester-name">{{ req.requestedByName }}</strong>
          <a-tag color="orange" class="permission-tag">
            {{ permissionLabel(req.permission) }}
          </a-tag>
        </div>

        <div class="card-body">
          <div class="field">
            <span class="label">Ressource :</span>
            <span>{{ req.resourceLabel || req.resourceId }}</span>
          </div>
          <div class="field">
            <span class="label">Raison :</span>
            <em>{{ req.staffReason }}</em>
          </div>
          <div class="field expires" :key="tick">
            <span class="label">Expire dans :</span>
            <span class="timer">{{ timeRemaining(req.expiresAt) }}</span>
          </div>
        </div>

        <a-input
          v-model:value="adminNotes[req._id]"
          placeholder="Note pour le staff (optionnelle)"
          size="small"
          class="admin-note"
        />

        <div class="card-actions">
          <a-button
            type="primary"
            size="small"
            :loading="loadingIds.has(req._id)"
            @click="approve(req)"
          >
            <template #icon><CheckOutlined /></template>
            Autoriser
          </a-button>
          <a-button
            danger
            size="small"
            :loading="loadingIds.has(req._id)"
            @click="reject(req)"
          >
            <template #icon><CloseOutlined /></template>
            Refuser
          </a-button>
        </div>
      </div>
    </a-drawer>
  </div>
</template>

<style scoped>
.delegation-panel {
  display: inline-flex;
  align-items: center;
}

.delegation-btn {
  display: flex;
  align-items: center;
  justify-content: center;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 0;
  color: #8c8c8c;
}

.empty-icon {
  font-size: 32px;
  margin-bottom: 12px;
  color: #bfbfbf;
}

.delegation-card {
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 16px;
  background: #fafafa;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.avatar {
  background-color: #1890ff;
  color: white;
  flex-shrink: 0;
}

.requester-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.permission-tag {
  flex-shrink: 0;
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
  font-size: 13px;
}

.field {
  display: flex;
  gap: 6px;
  align-items: flex-start;
}

.label {
  color: #8c8c8c;
  flex-shrink: 0;
  font-size: 12px;
}

.expires {
  color: #fa8c16;
}

.timer {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.admin-note {
  margin-bottom: 12px;
}

.card-actions {
  display: flex;
  gap: 8px;
}
</style>
