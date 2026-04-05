import type { DirectiveBinding, App } from 'vue';
import { useAdminAuthStore } from '@/stores/adminAuth';
import { getRolePermissions } from '@/config/permissions';

/**
 * v-permission directive
 *
 * Hides the element if the current user lacks the required permission.
 * owner and admin always pass (full access).
 *
 * Usage:
 *   <a-button v-permission="'dishes:create'">Ajouter</a-button>
 *   <a-button v-permission="'staff:delete'" danger>Supprimer</a-button>
 */
function applyPermission(el: HTMLElement, binding: DirectiveBinding<string>) {
  const required = binding.value;
  if (!required) { return; }

  const authStore = useAdminAuthStore();
  const role = authStore.user?.role ?? '';

  // owner and admin always have full access
  if (role === 'owner' || role === 'admin') { return; }

  const perms = getRolePermissions(role);
  if (!perms.includes(required as never)) {
    el.style.display = 'none';
  }
}

export const vPermission = {
  mounted: applyPermission,
  updated: applyPermission,
};

/**
 * Register v-permission globally on the app instance.
 */
export function registerPermissionDirective(app: App) {
  app.directive('permission', vPermission);
}
