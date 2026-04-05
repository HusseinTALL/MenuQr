import { computed } from 'vue';
import { useAdminAuthStore } from '@/stores/adminAuth';
import { ROLE_PERMISSIONS, type Permission } from '@/config/permissions';

/**
 * Composable for permission-based access control in the admin panel.
 *
 * Usage:
 *   const { can, canAny, canAll, role, isOwnerOrAdmin } = usePermissions();
 *
 *   // Check a single permission
 *   if (can('orders:delete')) { ... }
 *
 *   // Check any of multiple permissions
 *   if (canAny('campaigns:read', 'loyalty:read')) { ... }
 *
 *   // In templates
 *   <a-button v-if="can('dishes:create')">Ajouter un plat</a-button>
 */
export function usePermissions() {
  const authStore = useAdminAuthStore();

  const role = computed(() => authStore.user?.role ?? null);

  const userPermissions = computed<Permission[]>(() => {
    if (!role.value) { return []; }
    return ROLE_PERMISSIONS[role.value] ?? [];
  });

  /**
   * Returns true if the current user has the given permission.
   * owner and admin always return true (full access).
   */
  function can(permission: Permission | string): boolean {
    if (!role.value) { return false; }
    if (role.value === 'owner' || role.value === 'admin') { return true; }
    return userPermissions.value.includes(permission as Permission);
  }

  /**
   * Returns true if the current user has at least one of the given permissions.
   */
  function canAny(...permissions: (Permission | string)[]): boolean {
    return permissions.some(p => can(p));
  }

  /**
   * Returns true if the current user has all of the given permissions.
   */
  function canAll(...permissions: (Permission | string)[]): boolean {
    return permissions.every(p => can(p));
  }

  /** True for roles with broad management access (owner, admin, manager) */
  const isManager = computed(() =>
    role.value === 'owner' || role.value === 'admin' || role.value === 'manager',
  );

  /** True only for owner or admin */
  const isOwnerOrAdmin = computed(() =>
    role.value === 'owner' || role.value === 'admin',
  );

  return {
    role,
    userPermissions,
    can,
    canAny,
    canAll,
    isManager,
    isOwnerOrAdmin,
  };
}
