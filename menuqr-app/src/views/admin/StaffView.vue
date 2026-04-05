<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import {
  Table,
  Button,
  Input,
  Select,
  Tag,
  Modal,
  Form,
  FormItem,
  Switch,
  Space,
  Card,
  Tooltip,
  Popconfirm,
  message,
  Alert,
} from 'ant-design-vue';
import type { ColumnsType } from 'ant-design-vue/es/table';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  SearchOutlined,
  ReloadOutlined,
  KeyOutlined,
  UserOutlined,
  CopyOutlined,
} from '@ant-design/icons-vue';
import api, { type StaffMember, type CreateStaffData, type UpdateStaffData } from '@/services/api';
import { ROLE_PERMISSIONS } from '@/config/permissions';

// State
const loading = ref(false);
const staff = ref<StaffMember[]>([]);
const searchQuery = ref('');
const selectedRole = ref<string | undefined>(undefined);
const selectedStatus = ref<string | undefined>(undefined);

// Roles
const availableRoles = ref<{ value: string; label: string; permissions: string[] }[]>([]);

// Modal state
const modalVisible = ref(false);
const modalMode = ref<'create' | 'edit'>('create');
const modalLoading = ref(false);
const selectedStaff = ref<StaffMember | null>(null);

// Password modal
const passwordModalVisible = ref(false);
const tempPassword = ref('');

// Form
const formData = ref<CreateStaffData>({
  email: '',
  name: '',
  role: 'staff',
  customPermissions: [],
});

// Role options for filter
const roleFilterOptions = computed(() => [
  { label: 'Tous les rôles', value: undefined },
  ...availableRoles.value.map((r) => ({ label: r.label, value: r.value })),
]);

// Status options for filter
const statusOptions = [
  { label: 'Tous les statuts', value: undefined },
  { label: 'Actif', value: 'true' },
  { label: 'Inactif', value: 'false' },
];

// Role color mapping
const getRoleColor = (role: string) => {
  const colors: Record<string, string> = {
    owner: 'gold',
    admin: 'purple',
    manager: 'blue',
    kitchen: 'orange',
    cashier: 'green',
    staff: 'default',
    accountant: 'cyan',
    waiter: 'geekblue',
    host: 'lime',
    marketing: 'magenta',
  };
  return colors[role] || 'default';
};

// Role descriptions shown in the modal when a role is selected
const ROLE_DESCRIPTIONS: Record<string, { summary: string; areas: string[] }> = {
  owner:      { summary: 'Accès complet à toutes les fonctionnalités.',             areas: ['Tout'] },
  admin:      { summary: 'Accès large — sauf facturation.',                         areas: ['Opérations', 'Catalogue', 'Marketing', 'Gestion', 'Configuration'] },
  manager:    { summary: 'Gestion opérationnelle quotidienne.',                     areas: ['Commandes', 'Tables', 'Réservations', 'KDS', 'Livraisons', 'Personnel (lecture)'] },
  kitchen:    { summary: 'Accès cuisine uniquement.',                               areas: ['KDS', 'Commandes (statut)', 'Menu (lecture)'] },
  cashier:    { summary: 'Encaissement et suivi des commandes.',                    areas: ['Commandes', 'Tables', 'Réservations (statut)'] },
  staff:      { summary: 'Accès minimal — consultation.',                           areas: ['Commandes (statut)', 'Tables (lecture)', 'Réservations (lecture)'] },
  accountant: { summary: 'Finances, analytics et exports uniquement.',              areas: ['Dashboard', 'Analytics', 'Facturation', 'Statistiques commandes/livraisons', 'Export données'] },
  waiter:     { summary: 'Prise de commande et service en salle.',                  areas: ['Commandes', 'Tables', 'KDS', 'Menu (lecture)'] },
  host:       { summary: 'Accueil clients et gestion des réservations.',            areas: ['Tables', 'Réservations'] },
  marketing:  { summary: 'Campagnes, fidélité et avis clients.',                    areas: ['Campagnes SMS', 'Programme de fidélité', 'Avis clients', 'Analytics'] },
};

// Permission display labels for the tooltip in the table
const PERMISSION_LABELS: Record<string, string> = {
  'dashboard:read': 'Dashboard',
  'analytics:read': 'Analytics',
  'orders:read': 'Commandes',
  'orders:create': 'Créer commandes',
  'orders:update_status': 'Statut commandes',
  'orders:delete': 'Supprimer commandes',
  'tables:read': 'Tables',
  'tables:update': 'Modifier tables',
  'reservations:read': 'Réservations',
  'reservations:create': 'Créer réservations',
  'kds:access': 'KDS Cuisine',
  'dishes:read': 'Menu',
  'categories:read': 'Catégories',
  'campaigns:read': 'Campagnes',
  'campaigns:send': 'Envoyer campagnes',
  'loyalty:read': 'Fidélité',
  'loyalty:manage': 'Gérer fidélité',
  'reviews:read': 'Avis',
  'reviews:moderate': 'Modérer avis',
  'staff:read': 'Personnel',
  'billing:read': 'Facturation',
  'billing:manage': 'Gérer facturation',
  'deliveries:read': 'Livraisons',
  'drivers:read': 'Livreurs',
  'restaurant:settings': 'Paramètres',
  'data:export': 'Export données',
};

// Key permissions to highlight per role (max 4, shown as tags in the table)
const getKeyPermissions = (role: string): string[] => {
  const perms = ROLE_PERMISSIONS[role] ?? [];
  // Pick the most descriptive permissions for display, capped at 4
  const priority = ['kds:access', 'billing:manage', 'campaigns:send', 'loyalty:manage', 'data:export',
    'orders:create', 'orders:delete', 'reservations:create', 'staff:read', 'analytics:read',
    'tables:update', 'reviews:moderate', 'restaurant:settings', 'deliveries:read'];
  const highlights = priority.filter(p => perms.includes(p as never));
  if (highlights.length >= 2) { return highlights.slice(0, 3); }
  // Fallback: first 3 permissions that have a label
  return perms.filter(p => PERMISSION_LABELS[p]).slice(0, 3);
};

// Role info for the currently selected role in the modal
const selectedRoleInfo = computed(() => {
  const role = formData.value.role;
  if (!role) { return null; }
  return ROLE_DESCRIPTIONS[role] ?? null;
});

const selectedRolePermissionCount = computed(() => {
  const role = formData.value.role;
  if (!role) { return 0; }
  return (ROLE_PERMISSIONS[role] ?? []).length;
});

// Table columns
const columns: ColumnsType<StaffMember> = [
  {
    title: 'Nom',
    dataIndex: 'name',
    key: 'name',
    sorter: (a, b) => a.name.localeCompare(b.name),
  },
  {
    title: 'Email',
    dataIndex: 'email',
    key: 'email',
  },
  {
    title: 'Rôle',
    dataIndex: 'role',
    key: 'role',
  },
  {
    title: 'Accès clés',
    key: 'permissions',
    width: 260,
  },
  {
    title: 'Statut',
    dataIndex: 'isActive',
    key: 'isActive',
    width: 90,
  },
  {
    title: '2FA',
    dataIndex: 'twoFactorEnabled',
    key: 'twoFactorEnabled',
    width: 90,
  },
  {
    title: 'Dernière connexion',
    dataIndex: 'lastLogin',
    key: 'lastLogin',
  },
  {
    title: 'Actions',
    key: 'actions',
    fixed: 'right',
    width: 150,
  },
];

// Fetch staff
const fetchStaff = async () => {
  loading.value = true;
  try {
    const response = await api.getStaff({
      role: selectedRole.value,
      isActive: selectedStatus.value,
      search: searchQuery.value || undefined,
    });
    if (response.success && response.data) {
      staff.value = response.data.staff;
    }
  } catch (err) {
    message.error('Erreur lors du chargement du personnel');
    console.error(err);
  } finally {
    loading.value = false;
  }
};

// Fetch available roles
const fetchRoles = async () => {
  try {
    const response = await api.getAvailableRoles();
    if (response.success && response.data) {
      availableRoles.value = response.data.roles;
    }
  } catch (err) {
    console.error('Failed to fetch roles:', err);
  }
};

// Open create modal
const openCreateModal = () => {
  modalMode.value = 'create';
  formData.value = {
    email: '',
    name: '',
    role: 'staff',
    customPermissions: [],
  };
  selectedStaff.value = null;
  modalVisible.value = true;
};

// Open edit modal
const openEditModal = (member: StaffMember) => {
  modalMode.value = 'edit';
  selectedStaff.value = member;
  formData.value = {
    email: member.email,
    name: member.name,
    role: member.role,
    customPermissions: member.customPermissions || [],
  };
  modalVisible.value = true;
};

// Save staff
const handleSave = async () => {
  modalLoading.value = true;
  try {
    if (modalMode.value === 'create') {
      const response = await api.createStaffMember(formData.value);
      if (response.success && response.data) {
        message.success('Membre du personnel créé avec succès');
        tempPassword.value = response.data.temporaryPassword;
        passwordModalVisible.value = true;
        modalVisible.value = false;
        fetchStaff();
      } else {
        message.error(response.message || 'Erreur lors de la création');
      }
    } else if (selectedStaff.value) {
      const updateData: UpdateStaffData = {
        name: formData.value.name,
        role: formData.value.role,
        customPermissions: formData.value.customPermissions,
      };
      const response = await api.updateStaffMember(selectedStaff.value.id, updateData);
      if (response.success) {
        message.success('Membre du personnel mis à jour');
        modalVisible.value = false;
        fetchStaff();
      } else {
        message.error(response.message || 'Erreur lors de la mise à jour');
      }
    }
  } catch (err) {
    message.error('Erreur lors de la sauvegarde');
    console.error(err);
  } finally {
    modalLoading.value = false;
  }
};

// Toggle active status
const toggleActive = async (member: StaffMember) => {
  try {
    const response = await api.updateStaffMember(member.id, { isActive: !member.isActive });
    if (response.success) {
      message.success(`Membre ${member.isActive ? 'désactivé' : 'activé'} avec succès`);
      fetchStaff();
    }
  } catch (err) {
    message.error('Erreur lors de la mise à jour');
    console.error(err);
  }
};

// Delete staff
const handleDelete = async (id: string) => {
  try {
    const response = await api.deleteStaffMember(id);
    if (response.success) {
      message.success('Membre du personnel supprimé');
      fetchStaff();
    }
  } catch (err) {
    message.error('Erreur lors de la suppression');
    console.error(err);
  }
};

// Reset password
const handleResetPassword = async (id: string) => {
  try {
    const response = await api.resetStaffPassword(id);
    if (response.success && response.data) {
      tempPassword.value = response.data.temporaryPassword;
      passwordModalVisible.value = true;
    }
  } catch (err) {
    message.error('Erreur lors de la réinitialisation');
    console.error(err);
  }
};

// Copy password to clipboard
const copyPassword = () => {
  navigator.clipboard.writeText(tempPassword.value);
  message.success('Mot de passe copié');
};

onMounted(() => {
  fetchRoles();
  fetchStaff();
});
</script>

<template>
  <div class="staff-view">
    <!-- Header -->
    <div class="page-header">
      <h1>
        <UserOutlined />
        Gestion du personnel
      </h1>
      <Button v-permission="'staff:create'" type="primary" @click="openCreateModal">
        <PlusOutlined />
        Ajouter un membre
      </Button>
    </div>

    <!-- Filters -->
    <Card class="filters-card">
      <Space size="middle" wrap>
        <Input
          v-model:value="searchQuery"
          placeholder="Rechercher..."
          style="width: 250px"
          @pressEnter="fetchStaff"
        >
          <template #prefix>
            <SearchOutlined />
          </template>
        </Input>
        <Select
          v-model:value="selectedRole"
          :options="roleFilterOptions"
          style="width: 180px"
          placeholder="Filtrer par rôle"
          @change="fetchStaff"
        />
        <Select
          v-model:value="selectedStatus"
          :options="statusOptions"
          style="width: 150px"
          placeholder="Statut"
          @change="fetchStaff"
        />
        <Button @click="fetchStaff">
          <ReloadOutlined />
          Actualiser
        </Button>
      </Space>
    </Card>

    <!-- Table -->
    <Card>
      <Table
        :columns="columns"
        :data-source="staff"
        :loading="loading"
        :row-key="(record: StaffMember) => record.id"
        :scroll="{ x: 1000 }"
        :pagination="{ pageSize: 10, showSizeChanger: true }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'role'">
            <Tooltip :title="ROLE_DESCRIPTIONS[record.role]?.summary">
              <Tag :color="getRoleColor(record.role)">
                {{ record.roleDisplayName }}
              </Tag>
            </Tooltip>
          </template>
          <template v-else-if="column.key === 'permissions'">
            <div class="permission-tags">
              <Tag
                v-for="perm in getKeyPermissions(record.role)"
                :key="perm"
                class="perm-tag"
              >
                {{ PERMISSION_LABELS[perm] ?? perm }}
              </Tag>
              <span
                v-if="(ROLE_PERMISSIONS[record.role]?.length ?? 0) > 3"
                class="perm-more"
              >
                +{{ (ROLE_PERMISSIONS[record.role]?.length ?? 0) - 3 }} autres
              </span>
            </div>
          </template>
          <template v-else-if="column.key === 'isActive'">
            <Tag :color="record.isActive ? 'success' : 'error'">
              {{ record.isActive ? 'Actif' : 'Inactif' }}
            </Tag>
          </template>
          <template v-else-if="column.key === 'twoFactorEnabled'">
            <Tag :color="record.twoFactorEnabled ? 'blue' : 'default'">
              {{ record.twoFactorEnabled ? 'Activé' : 'Désactivé' }}
            </Tag>
          </template>
          <template v-else-if="column.key === 'lastLogin'">
            {{ record.lastLogin ? new Date(record.lastLogin).toLocaleString('fr-FR') : 'Jamais' }}
          </template>
          <template v-else-if="column.key === 'actions'">
            <Space>
              <Tooltip title="Modifier">
                <Button v-permission="'staff:update'" type="text" size="small" @click="openEditModal(record as StaffMember)">
                  <EditOutlined />
                </Button>
              </Tooltip>
              <Tooltip :title="record.isActive ? 'Désactiver' : 'Activer'">
                <Switch
                  :checked="record.isActive"
                  size="small"
                  @change="toggleActive(record as StaffMember)"
                />
              </Tooltip>
              <Tooltip title="Réinitialiser le mot de passe">
                <Button v-permission="'staff:update'" type="text" size="small" @click="handleResetPassword(record.id)">
                  <KeyOutlined />
                </Button>
              </Tooltip>
              <Popconfirm
                v-permission="'staff:delete'"
                title="Supprimer ce membre ?"
                description="Cette action est irréversible."
                ok-text="Supprimer"
                cancel-text="Annuler"
                @confirm="handleDelete(record.id)"
              >
                <Tooltip title="Supprimer">
                  <Button type="text" size="small" danger>
                    <DeleteOutlined />
                  </Button>
                </Tooltip>
              </Popconfirm>
            </Space>
          </template>
        </template>
      </Table>
    </Card>

    <!-- Create/Edit Modal -->
    <Modal
      v-model:open="modalVisible"
      :title="modalMode === 'create' ? 'Ajouter un membre' : 'Modifier un membre'"
      :confirm-loading="modalLoading"
      @ok="handleSave"
    >
      <Form :label-col="{ span: 6 }" :wrapper-col="{ span: 18 }">
        <FormItem label="Email" required>
          <Input
            v-model:value="formData.email"
            placeholder="email@example.com"
            :disabled="modalMode === 'edit'"
          />
        </FormItem>
        <FormItem label="Nom" required>
          <Input v-model:value="formData.name" placeholder="Nom complet" />
        </FormItem>
        <FormItem label="Rôle" required>
          <Select
            v-model:value="formData.role"
            :options="availableRoles.map((r) => ({ label: r.label, value: r.value }))"
            placeholder="Sélectionner un rôle"
          />
        </FormItem>

        <!-- Role preview -->
        <FormItem v-if="selectedRoleInfo" :wrapper-col="{ offset: 6, span: 18 }">
          <div class="role-preview">
            <div class="role-preview-header">
              <Tag :color="getRoleColor(formData.role)" class="role-preview-tag">
                {{ availableRoles.find(r => r.value === formData.role)?.label ?? formData.role }}
              </Tag>
              <span class="role-perm-count">{{ selectedRolePermissionCount }} permission(s)</span>
            </div>
            <p class="role-summary">{{ selectedRoleInfo.summary }}</p>
            <div class="role-areas">
              <Tag
                v-for="area in selectedRoleInfo.areas"
                :key="area"
                class="area-tag"
              >
                {{ area }}
              </Tag>
            </div>
          </div>
        </FormItem>
      </Form>
      <Alert
        v-if="modalMode === 'create'"
        type="info"
        show-icon
        message="Un mot de passe temporaire sera généré et affiché après la création."
        style="margin-top: 16px"
      />
    </Modal>

    <!-- Password Modal -->
    <Modal
      v-model:open="passwordModalVisible"
      title="Mot de passe temporaire"
      :footer="null"
    >
      <Alert
        type="warning"
        show-icon
        message="Conservez ce mot de passe"
        description="Ce mot de passe ne sera plus affiché. Communiquez-le au membre du personnel de manière sécurisée."
        style="margin-bottom: 16px"
      />
      <div class="password-display">
        <Input :value="tempPassword" readonly style="font-family: monospace" />
        <Button type="primary" @click="copyPassword">
          <CopyOutlined />
          Copier
        </Button>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.staff-view {
  padding: 24px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.page-header h1 {
  margin: 0;
  font-size: 24px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.filters-card {
  margin-bottom: 16px;
}

.password-display {
  display: flex;
  gap: 8px;
}

/* Permissions column */
.permission-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.perm-tag {
  font-size: 11px;
  padding: 0 6px;
  line-height: 18px;
}

.perm-more {
  font-size: 11px;
  color: #8c8c8c;
  white-space: nowrap;
}

/* Role preview in modal */
.role-preview {
  background: #f5f5f5;
  border: 1px solid #e8e8e8;
  border-radius: 6px;
  padding: 10px 12px;
}

.role-preview-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.role-preview-tag {
  margin: 0;
}

.role-perm-count {
  font-size: 12px;
  color: #8c8c8c;
}

.role-summary {
  margin: 0 0 8px;
  font-size: 13px;
  color: #595959;
}

.role-areas {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.area-tag {
  font-size: 11px;
  background: #e6f4ff;
  border-color: #91caff;
  color: #0958d9;
}
</style>
