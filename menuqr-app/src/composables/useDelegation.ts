/**
 * useDelegation — Staff-side delegation flow composable
 *
 * Usage in a view:
 *   const { requestAuthorization, executeWithDelegation, delegationStatus } = useDelegation();
 *
 *   const handleDelete = async (item) => {
 *     try {
 *       await api.delete(item._id);
 *     } catch (err: any) {
 *       if (err.response?.data?.requiresDelegation || err.requiresDelegation) {
 *         await handleDelegation(item);
 *       }
 *     }
 *   };
 *
 *   const handleDelegation = async (item) => {
 *     try {
 *       const token = await requestAuthorization({
 *         permission: 'orders:delete',
 *         resourceType: 'Order',
 *         resourceId: item._id,
 *         resourceLabel: `Commande #${item.orderNumber}`,
 *         staffReason: 'Erreur de commande, client annulé',
 *       });
 *       await executeWithDelegation(token, () => api.delete(item._id));
 *       message.success('Supprimé avec autorisation');
 *     } catch (err: any) {
 *       message.error(err.message || 'Demande refusée');
 *     }
 *   };
 */

import { ref } from 'vue';
import { message } from 'ant-design-vue';
import api from '@/services/api';
import { useDelegationEvents, type DelegationApprovedData, type DelegationRejectedData } from '@/composables/useSocket';

export type DelegationStatus = 'idle' | 'pending' | 'approved' | 'rejected';

export interface RequestAuthorizationParams {
  permission: string;
  resourceType: string;
  resourceId: string;
  resourceLabel?: string;
  staffReason: string;
}

export function useDelegation() {
  const delegationStatus = ref<DelegationStatus>('idle');
  const pendingDelegationId = ref<string | null>(null);
  const { onApproved, onRejected } = useDelegationEvents();

  /**
   * Request a temporary delegation from an admin/manager.
   * Returns a Promise that resolves with the one-time token when approved,
   * or rejects with an error when rejected or timed out.
   */
  const requestAuthorization = (params: RequestAuthorizationParams): Promise<string> => {
    delegationStatus.value = 'pending';
    return api.delegation.request(params)
      .then((res) => {
        if (!res.success || !res.data) {
          throw new Error('Impossible de créer la demande');
        }

        const delegationId = res.data.delegationId;
        pendingDelegationId.value = delegationId;

        message.loading({ content: 'En attente d\'autorisation du responsable…', key: 'delegation', duration: 0 });

        return new Promise<string>((resolve, reject) => {
          // Timeout after 11 minutes (request expires in 10)
          const timeout = setTimeout(() => {
            delegationStatus.value = 'idle';
            pendingDelegationId.value = null;
            message.destroy('delegation');
            cleanup();
            reject(new Error('La demande d\'autorisation a expiré'));
          }, 11 * 60 * 1000);

          const cleanup = () => {
            clearTimeout(timeout);
            removeApproved();
            removeRejected();
          };

          const removeApproved = onApproved((data: DelegationApprovedData) => {
            if (data.delegationId !== delegationId) { return; }
            cleanup();
            delegationStatus.value = 'approved';
            message.destroy('delegation');
            if (data.adminNote) {
              message.info(`Note du responsable : ${data.adminNote}`);
            }
            resolve(data.token);
          });

          const removeRejected = onRejected((data: DelegationRejectedData) => {
            if (data.delegationId !== delegationId) { return; }
            cleanup();
            delegationStatus.value = 'rejected';
            pendingDelegationId.value = null;
            message.destroy('delegation');
            reject(new Error(data.rejectionReason || 'Demande refusée par le responsable'));
          });
        });
      })
      .catch((err: unknown) => {
        delegationStatus.value = 'idle';
        const errMsg = err instanceof Error ? err.message : 'Erreur lors de la demande';
        throw new Error(errMsg);
      });
  };

  /**
   * Execute an action with a delegation token.
   * Sets the token on the API service, runs the action, then clears it.
   */
  const executeWithDelegation = async <T>(token: string, action: () => Promise<T>): Promise<T> => {
    api.setDelegationToken(token);
    try {
      return await action();
    } finally {
      api.clearDelegationToken();
      delegationStatus.value = 'idle';
      pendingDelegationId.value = null;
    }
  };

  return {
    delegationStatus,
    pendingDelegationId,
    requestAuthorization,
    executeWithDelegation,
  };
}
