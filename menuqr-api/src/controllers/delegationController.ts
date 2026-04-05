import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { DelegationToken } from '../models/DelegationToken.js';
import { AuditLog } from '../models/index.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { userHasPermission } from '../middleware/permission.js';
import type { Permission } from '../config/permissions.js';
import {
  emitDelegationRequest,
  emitDelegationApproved,
  emitDelegationRejected,
  emitDelegationUsed,
} from '../services/socketService.js';

// ============================================================
// Staff — Request a temporary permission
// POST /api/admin/delegation/request
// ============================================================
export const requestDelegation = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const staff = req.user!;
  const { permission, resourceType, resourceId, resourceLabel, staffReason } = req.body;

  if (!permission || !resourceType || !resourceId || !staffReason) {
    throw new ApiError(400, 'permission, resourceType, resourceId et staffReason sont requis');
  }

  // Make sure the staff member genuinely lacks the permission
  if (userHasPermission(staff, permission as Permission)) {
    throw new ApiError(400, 'Vous avez déjà cette permission');
  }

  if (!staff.restaurantId) {
    throw new ApiError(403, 'Aucun restaurant associé à ce compte');
  }

  const delegation = await DelegationToken.create({
    requestedBy: staff._id,
    requestedByName: staff.name,
    restaurantId: staff.restaurantId,
    permission,
    resourceType,
    resourceId,
    resourceLabel,
    staffReason,
    // 10 minutes for admin to approve
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    status: 'pending',
  });

  // Notify admins/managers via socket
  emitDelegationRequest(staff.restaurantId.toString(), {
    delegationId: delegation._id.toString(),
    requestedBy: staff.name,
    permission,
    resourceLabel,
    staffReason,
  });

  res.json({ success: true, data: { delegationId: delegation._id } });
});

// ============================================================
// Admin/Manager — Approve a pending request
// POST /api/admin/delegation/:id/approve
// ============================================================
export const approveDelegation = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const admin = req.user!;
  const { adminNote } = req.body;

  const delegation = await DelegationToken.findById(req.params.id);

  if (!delegation || delegation.status !== 'pending') {
    throw new ApiError(404, 'Demande introuvable ou déjà traitée');
  }

  // Verify the delegation belongs to this admin's restaurant
  if (delegation.restaurantId.toString() !== admin.restaurantId?.toString()) {
    throw new ApiError(403, 'Accès refusé');
  }

  // An admin cannot delegate a permission they don't have themselves
  if (!userHasPermission(admin, delegation.permission as Permission)) {
    throw new ApiError(403, 'Vous ne pouvez pas déléguer une permission que vous n\'avez pas');
  }

  await delegation.updateOne({
    status: 'approved',
    grantedBy: admin._id,
    grantedByName: admin.name,
    adminNote,
    // 5 minutes to execute the action once approved
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });

  // Reload to get updated token value
  const updated = await DelegationToken.findById(delegation._id);

  // Notify the requesting staff member
  emitDelegationApproved(delegation.requestedBy.toString(), {
    delegationId: delegation._id.toString(),
    token: updated!.token,
    permission: delegation.permission,
    resourceLabel: delegation.resourceLabel,
    expiresAt: updated!.expiresAt,
    adminNote,
  });

  await AuditLog.create({
    action: 'permission_change',
    category: 'staff',
    userId: admin._id,
    userName: admin.name,
    userEmail: admin.email,
    userRole: admin.role,
    targetType: 'User',
    targetId: delegation.requestedBy,
    targetName: delegation.requestedByName,
    description: `Délégation accordée à ${delegation.requestedByName} : ${delegation.permission} sur ${delegation.resourceLabel ?? delegation.resourceId}`,
    metadata: { delegationId: delegation._id, permission: delegation.permission },
  });

  res.json({ success: true });
});

// ============================================================
// Admin/Manager — Reject a pending request
// POST /api/admin/delegation/:id/reject
// ============================================================
export const rejectDelegation = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const admin = req.user!;
  const { rejectionReason } = req.body;

  const delegation = await DelegationToken.findById(req.params.id);

  if (!delegation || delegation.status !== 'pending') {
    throw new ApiError(404, 'Demande introuvable ou déjà traitée');
  }

  if (delegation.restaurantId.toString() !== admin.restaurantId?.toString()) {
    throw new ApiError(403, 'Accès refusé');
  }

  await delegation.updateOne({ status: 'rejected', rejectionReason });

  emitDelegationRejected(delegation.requestedBy.toString(), {
    delegationId: delegation._id.toString(),
    rejectionReason,
  });

  res.json({ success: true });
});

// ============================================================
// Admin/Manager — List pending requests for the restaurant
// GET /api/admin/delegation/pending
// ============================================================
export const getPendingDelegations = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const admin = req.user!;

  if (!admin.restaurantId) {
    throw new ApiError(403, 'Aucun restaurant associé à ce compte');
  }

  const delegations = await DelegationToken.find({
    restaurantId: new mongoose.Types.ObjectId(admin.restaurantId.toString()),
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  res.json({ success: true, data: delegations });
});

// ============================================================
// Internal helper — called after a delegated action executes
// Notifies the approving admin and logs the usage
// ============================================================
export async function auditDelegationUsed(req: Request, actionLabel: string, resourceLabel: string): Promise<void> {
  if (!req.delegation) { return; }

  const delegation = req.delegation;

  emitDelegationUsed(delegation.grantedBy!.toString(), {
    delegationId: delegation._id.toString(),
    action: actionLabel,
    resourceLabel,
    executedBy: req.user!.name,
  });

  await AuditLog.create({
    action: 'delete',       // Caller can override this if needed via direct AuditLog.create
    category: 'staff',
    userId: req.user!._id,
    userName: req.user!.name,
    userEmail: req.user!.email,
    userRole: req.user!.role,
    description: `${actionLabel} par délégation accordée par ${delegation.grantedByName}`,
    metadata: {
      delegationId: delegation._id,
      grantedBy: delegation.grantedByName,
      permission: delegation.permission,
    },
  });
}
