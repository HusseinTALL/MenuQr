/**
 * Table Session Controller for MenuQR
 * Handles HTTP endpoints for shared cart sessions
 */

import { Request, Response, NextFunction } from 'express';
import { tableSessionService } from '../services/tableSessionService.js';
import { emitTableSessionEvent } from '../services/socketService.js';
import { ApiError } from '../middleware/errorHandler.js';

// ============================================================================
// Types
// ============================================================================

interface JoinSessionBody {
  restaurantId: string;
  tableNumber: string;
  participantId?: string;
  displayName?: string;
  customerId?: string;
}

interface AddCartItemBody {
  participantId: string;
  dishId: string;
  quantity: number;
  selectedOptions?: Array<{
    optionId: string;
    optionName: string;
    choiceIds: string[];
    choices: Array<{ id: string; name: string; priceModifier: number }>;
    priceModifier: number;
  }>;
  notes?: string;
}

interface UpdateCartItemBody {
  participantId: string;
  quantity?: number;
  notes?: string;
}

interface LeaveSessionBody {
  participantId: string;
}

interface UpdateStatusBody {
  participantId: string;
  status: 'active' | 'ordering' | 'locked' | 'submitted' | 'closed';
}

interface UpdateNotesBody {
  participantId: string;
  notes: string;
}

interface ToggleReadyBody {
  participantId: string;
}

interface SendQuickMessageBody {
  participantId: string;
  messageType: string;
  customText?: string;
}

interface SubmitOrderBody {
  participantId: string;
  paymentMode: 'together' | 'split';
  tipPercentage?: number;
  orderNotes?: string;
}

// ============================================================================
// Helper: Async Handler Wrapper
// ============================================================================

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

const asyncHandler = (fn: AsyncHandler) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// ============================================================================
// Controllers
// ============================================================================

/**
 * @swagger
 * /api/table-sessions/join:
 *   post:
 *     summary: Join or create a table session
 *     tags: [Table Sessions]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - restaurantId
 *               - tableNumber
 *             properties:
 *               restaurantId:
 *                 type: string
 *               tableNumber:
 *                 type: string
 *               participantId:
 *                 type: string
 *               displayName:
 *                 type: string
 *               customerId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Successfully joined or created session
 */
export const joinSession = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as JoinSessionBody;

  if (!body.restaurantId || !body.tableNumber) {
    throw new ApiError(400, 'restaurantId et tableNumber sont requis');
  }

  const result = await tableSessionService.joinOrCreateSession({
    restaurantId: body.restaurantId,
    tableNumber: body.tableNumber,
    participantId: body.participantId,
    displayName: body.displayName,
    customerId: body.customerId,
  });

  // Emit WebSocket event for new participant (if joining existing session)
  if (!result.isNewSession) {
    emitTableSessionEvent(
      body.restaurantId,
      body.tableNumber,
      'session:participant:joined',
      {
        participant: result.participant,
        participantCount: result.session.participants.filter((p) => p.isConnected).length,
      }
    );
  }

  res.status(200).json({
    success: true,
    data: {
      sessionCode: result.sessionCode,
      sessionId: result.sessionId,
      participant: result.participant,
      isNewSession: result.isNewSession,
      session: result.session,
    },
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}:
 *   get:
 *     summary: Get session by code
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: participantId
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Session details
 */
export const getSession = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode } = req.params;
  const participantId = req.query.participantId as string | undefined;

  const session = await tableSessionService.getSessionByCode(sessionCode, participantId);

  res.status(200).json({
    success: true,
    data: session,
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}/cart:
 *   post:
 *     summary: Add item to shared cart
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - participantId
 *               - dishId
 *               - quantity
 *             properties:
 *               participantId:
 *                 type: string
 *               dishId:
 *                 type: string
 *               quantity:
 *                 type: number
 *               selectedOptions:
 *                 type: array
 *               notes:
 *                 type: string
 *     responses:
 *       200:
 *         description: Item added to cart
 */
export const addCartItem = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode } = req.params;
  const body = req.body as AddCartItemBody;

  if (!body.participantId || !body.dishId || !body.quantity) {
    throw new ApiError(400, 'participantId, dishId et quantity sont requis');
  }

  const { session, item } = await tableSessionService.addCartItem(sessionCode, {
    participantId: body.participantId,
    dishId: body.dishId,
    quantity: body.quantity,
    selectedOptions: body.selectedOptions,
    notes: body.notes,
  });

  // Get participant info for the event
  const addedBy = session.participants.find((p) => p.participantId === body.participantId);

  // Emit WebSocket event
  emitTableSessionEvent(
    session.restaurantId.toString(),
    session.tableNumber,
    'cart:item:added',
    {
      item,
      addedBy: addedBy ? { participantId: addedBy.participantId, displayName: addedBy.displayName, color: addedBy.color } : null,
      cartSubtotal: session.cartSubtotal,
    }
  );

  res.status(200).json({
    success: true,
    data: {
      item,
      cartSubtotal: session.cartSubtotal,
    },
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}/cart/{itemId}:
 *   put:
 *     summary: Update cart item
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - participantId
 *             properties:
 *               participantId:
 *                 type: string
 *               quantity:
 *                 type: number
 *               notes:
 *                 type: string
 *     responses:
 *       200:
 *         description: Item updated
 */
export const updateCartItem = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode, itemId } = req.params;
  const body = req.body as UpdateCartItemBody;

  if (!body.participantId) {
    throw new ApiError(400, 'participantId est requis');
  }

  const { session, item } = await tableSessionService.updateCartItem(sessionCode, itemId, {
    participantId: body.participantId,
    quantity: body.quantity,
    notes: body.notes,
  });

  // Get participant info for the event
  const updatedBy = session.participants.find((p) => p.participantId === body.participantId);

  // Emit WebSocket event
  emitTableSessionEvent(
    session.restaurantId.toString(),
    session.tableNumber,
    'cart:item:updated',
    {
      itemId,
      item,
      updatedBy: updatedBy ? { participantId: updatedBy.participantId, displayName: updatedBy.displayName, color: updatedBy.color } : null,
      cartSubtotal: session.cartSubtotal,
    }
  );

  res.status(200).json({
    success: true,
    data: {
      item,
      cartSubtotal: session.cartSubtotal,
    },
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}/cart/{itemId}:
 *   delete:
 *     summary: Remove cart item
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: participantId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Item removed
 */
export const removeCartItem = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode, itemId } = req.params;
  const participantId = req.query.participantId as string;

  if (!participantId) {
    throw new ApiError(400, 'participantId est requis');
  }

  const session = await tableSessionService.removeCartItem(sessionCode, itemId, participantId);

  // Get participant info for the event
  const removedBy = session.participants.find((p) => p.participantId === participantId);

  // Emit WebSocket event
  emitTableSessionEvent(
    session.restaurantId.toString(),
    session.tableNumber,
    'cart:item:removed',
    {
      itemId,
      removedBy: removedBy ? { participantId: removedBy.participantId, displayName: removedBy.displayName, color: removedBy.color } : null,
      cartSubtotal: session.cartSubtotal,
    }
  );

  res.status(200).json({
    success: true,
    data: {
      cartSubtotal: session.cartSubtotal,
    },
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}/leave:
 *   post:
 *     summary: Leave session
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - participantId
 *             properties:
 *               participantId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Left session
 */
export const leaveSession = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode } = req.params;
  const body = req.body as LeaveSessionBody;

  if (!body.participantId) {
    throw new ApiError(400, 'participantId est requis');
  }

  const { session, newHostId } = await tableSessionService.leaveSession(sessionCode, body.participantId);

  // Emit WebSocket event
  emitTableSessionEvent(
    session.restaurantId.toString(),
    session.tableNumber,
    'session:participant:left',
    {
      participantId: body.participantId,
      newHostId,
      participantCount: session.participants.filter((p) => p.isConnected).length,
    }
  );

  res.status(200).json({
    success: true,
    message: 'Vous avez quitté la session',
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}/status:
 *   put:
 *     summary: Update session status (host only)
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - participantId
 *               - status
 *             properties:
 *               participantId:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [active, ordering, locked, submitted, closed]
 *     responses:
 *       200:
 *         description: Status updated
 */
export const updateSessionStatus = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode } = req.params;
  const body = req.body as UpdateStatusBody;

  if (!body.participantId || !body.status) {
    throw new ApiError(400, 'participantId et status sont requis');
  }

  const session = await tableSessionService.updateSessionStatus(
    sessionCode,
    body.participantId,
    body.status
  );

  // Get host info for the event
  const changedBy = session.participants.find((p) => p.participantId === body.participantId);

  // Emit WebSocket event
  emitTableSessionEvent(
    session.restaurantId.toString(),
    session.tableNumber,
    'session:status:changed',
    {
      status: session.status,
      changedBy: changedBy ? { participantId: changedBy.participantId, displayName: changedBy.displayName } : null,
    }
  );

  res.status(200).json({
    success: true,
    data: {
      status: session.status,
    },
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}/notes:
 *   put:
 *     summary: Update order notes
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - participantId
 *               - notes
 *             properties:
 *               participantId:
 *                 type: string
 *               notes:
 *                 type: string
 *     responses:
 *       200:
 *         description: Notes updated
 */
export const updateOrderNotes = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode } = req.params;
  const body = req.body as UpdateNotesBody;

  if (!body.participantId) {
    throw new ApiError(400, 'participantId est requis');
  }

  const session = await tableSessionService.updateOrderNotes(
    sessionCode,
    body.participantId,
    body.notes || ''
  );

  res.status(200).json({
    success: true,
    data: {
      orderNotes: session.orderNotes,
    },
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}/ready:
 *   post:
 *     summary: Toggle ready status
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - participantId
 *             properties:
 *               participantId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Ready status toggled
 */
export const toggleReady = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode } = req.params;
  const body = req.body as ToggleReadyBody;

  if (!body.participantId) {
    throw new ApiError(400, 'participantId est requis');
  }

  const result = await tableSessionService.toggleReady(sessionCode, body.participantId);

  // Emit WebSocket event
  emitTableSessionEvent(
    result.session.restaurantId.toString(),
    result.session.tableNumber,
    'session:participant:ready',
    {
      participantId: body.participantId,
      isReady: result.isReady,
      readyCount: result.readyCount,
      totalCount: result.totalCount,
    }
  );

  res.status(200).json({
    success: true,
    data: {
      isReady: result.isReady,
      readyCount: result.readyCount,
      totalCount: result.totalCount,
    },
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}/messages:
 *   post:
 *     summary: Send quick message
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - participantId
 *               - messageType
 *             properties:
 *               participantId:
 *                 type: string
 *               messageType:
 *                 type: string
 *                 enum: [wave, ready, wait, add_more, question, thumbs_up, custom]
 *               customText:
 *                 type: string
 *     responses:
 *       200:
 *         description: Message sent
 */
export const sendQuickMessage = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode } = req.params;
  const body = req.body as SendQuickMessageBody;

  if (!body.participantId || !body.messageType) {
    throw new ApiError(400, 'participantId et messageType sont requis');
  }

  const result = await tableSessionService.sendQuickMessage(sessionCode, {
    participantId: body.participantId,
    messageType: body.messageType as 'wave' | 'ready' | 'wait' | 'add_more' | 'question' | 'thumbs_up' | 'custom',
    customText: body.customText,
  });

  // Emit WebSocket event
  emitTableSessionEvent(
    result.session.restaurantId.toString(),
    result.session.tableNumber,
    'session:quick:message',
    result.message
  );

  res.status(200).json({
    success: true,
    data: {
      messageId: result.message.messageId,
    },
  });
});

/**
 * @swagger
 * /api/table-sessions/{sessionCode}/submit:
 *   post:
 *     summary: Submit order from table session
 *     tags: [Table Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionCode
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - participantId
 *               - paymentMode
 *             properties:
 *               participantId:
 *                 type: string
 *               paymentMode:
 *                 type: string
 *                 enum: [together, split]
 *               tipPercentage:
 *                 type: number
 *               orderNotes:
 *                 type: string
 *     responses:
 *       200:
 *         description: Order submitted successfully
 */
export const submitOrder = asyncHandler(async (req: Request, res: Response) => {
  const { sessionCode } = req.params;
  const body = req.body as SubmitOrderBody;

  if (!body.participantId || !body.paymentMode) {
    throw new ApiError(400, 'participantId et paymentMode sont requis');
  }

  const result = await tableSessionService.submitOrder(sessionCode, {
    participantId: body.participantId,
    paymentMode: body.paymentMode,
    tipPercentage: body.tipPercentage,
    orderNotes: body.orderNotes,
  });

  // Emit WebSocket event
  emitTableSessionEvent(
    result.session.restaurantId.toString(),
    result.session.tableNumber,
    'session:order:submitted',
    {
      order: result.order,
      participantShares: result.participantShares,
    }
  );

  res.status(200).json({
    success: true,
    data: {
      order: result.order,
      participantShares: result.participantShares,
    },
  });
});

// ============================================================================
// Export
// ============================================================================

export default {
  joinSession,
  getSession,
  addCartItem,
  updateCartItem,
  removeCartItem,
  leaveSession,
  updateSessionStatus,
  updateOrderNotes,
  toggleReady,
  sendQuickMessage,
  submitOrder,
};
