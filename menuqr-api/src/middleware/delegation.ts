/**
 * Delegation Middleware
 *
 * Allows a staff member to perform a sensitive action by presenting a
 * one-time delegation token granted by an admin/manager, instead of having
 * the permission permanently assigned to their role.
 *
 * Usage (replaces hasPermission on sensitive routes):
 *   router.delete('/orders/:id',
 *     authenticate,
 *     requireDelegationOrPermission('orders:delete'),
 *     deleteOrder
 *   );
 */

import { Request, Response, NextFunction } from 'express';
import { DelegationToken } from '../models/DelegationToken.js';
import { userHasPermission } from './permission.js';
import { ApiError } from './errorHandler.js';
import type { Permission } from '../config/permissions.js';

export function requireDelegationOrPermission(permission: Permission | string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const user = req.user;

    if (!user) {
      return next(new ApiError(401, 'Authentication required'));
    }

    // Case 1: user has the permission via their role
    if (userHasPermission(user, permission as Permission)) {
      return next();
    }

    // Case 2: temporary delegation via header
    const delegationToken = req.headers['x-delegation-token'] as string | undefined;

    if (!delegationToken) {
      res.status(403).json({
        success: false,
        code: 'PERMISSION_DENIED',
        requiresDelegation: true,
        permission,
        message: 'Permission insuffisante. Demandez une autorisation à votre responsable.',
      });
      return;
    }

    // Validate the token
    const delegation = await DelegationToken.findOne({
      token: delegationToken,
      status: 'approved',
      permission,
      requestedBy: user._id,
      expiresAt: { $gt: new Date() },
      $expr: { $lt: ['$usedCount', '$usageLimit'] },
    });

    if (!delegation) {
      res.status(403).json({
        success: false,
        code: 'INVALID_DELEGATION_TOKEN',
        message: 'Token de délégation invalide, expiré ou déjà utilisé.',
      });
      return;
    }

    // Verify the token targets the right resource
    const resourceId = req.params.id ?? req.params.orderId ?? req.params.dishId ?? req.params.tableId;
    if (resourceId && delegation.resourceId !== resourceId) {
      res.status(403).json({
        success: false,
        code: 'DELEGATION_RESOURCE_MISMATCH',
        message: 'Ce token ne concerne pas cette ressource.',
      });
      return;
    }

    // Consume the token atomically (prevents race conditions)
    const newCount = delegation.usedCount + 1;
    await DelegationToken.updateOne(
      { _id: delegation._id },
      {
        $inc: { usedCount: 1 },
        $set: {
          usedAt: new Date(),
          status: newCount >= delegation.usageLimit ? 'used' : 'approved',
        },
      }
    );

    // Attach to request for post-action audit
    req.delegation = delegation;
    next();
  };
}
