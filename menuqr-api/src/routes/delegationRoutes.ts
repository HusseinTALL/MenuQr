import { Router } from 'express';
import {
  requestDelegation,
  approveDelegation,
  rejectDelegation,
  getPendingDelegations,
} from '../controllers/delegationController.js';
import { authenticate } from '../middleware/auth.js';
import { hasAnyPermission, PERMISSIONS } from '../middleware/permission.js';

const router = Router();

// All delegation routes require authentication
router.use(authenticate);

/**
 * Staff — Request a temporary permission for a specific action
 * Any authenticated restaurant user can request a delegation
 */
router.post('/request', requestDelegation);

/**
 * Admin/Manager — List pending requests for their restaurant
 * Requires staff management or broad management access
 */
router.get(
  '/pending',
  hasAnyPermission([PERMISSIONS.STAFF_READ, PERMISSIONS.STAFF_UPDATE]),
  getPendingDelegations
);

/**
 * Admin/Manager — Approve a pending delegation request
 */
router.post(
  '/:id/approve',
  hasAnyPermission([PERMISSIONS.STAFF_READ, PERMISSIONS.STAFF_UPDATE]),
  approveDelegation
);

/**
 * Admin/Manager — Reject a pending delegation request
 */
router.post(
  '/:id/reject',
  hasAnyPermission([PERMISSIONS.STAFF_READ, PERMISSIONS.STAFF_UPDATE]),
  rejectDelegation
);

export default router;
