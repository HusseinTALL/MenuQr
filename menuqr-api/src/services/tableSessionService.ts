/**
 * Table Session Service for MenuQR
 * Handles shared cart sessions for group ordering at tables
 */

import mongoose from 'mongoose';
import { randomBytes } from 'crypto';
import {
  TableSession,
  type ITableSession,
  type IParticipant,
  type ISharedCartItem,
  type ICartSelectedOption,
  type TableSessionStatus,
} from '../models/TableSession.js';
import { Dish } from '../models/Dish.js';
import { Restaurant } from '../models/Restaurant.js';
import { ApiError } from '../middleware/errorHandler.js';
import { logger } from '../utils/logger.js';

// ============================================================================
// Types
// ============================================================================

export interface JoinSessionData {
  restaurantId: string;
  tableNumber: string;
  participantId?: string;
  displayName?: string;
  customerId?: string;
}

export interface JoinSessionResult {
  sessionCode: string;
  sessionId: string;
  participant: IParticipant;
  isNewSession: boolean;
  session: ITableSession;
}

export interface AddCartItemData {
  participantId: string;
  dishId: string;
  quantity: number;
  selectedOptions?: ICartSelectedOption[];
  notes?: string;
}

export interface UpdateCartItemData {
  participantId: string;
  quantity?: number;
  notes?: string;
}

// ============================================================================
// Helper Functions
// ============================================================================

// Predefined color palette for participants
const PARTICIPANT_COLORS = [
  '#FF5733', // Red-Orange
  '#33A1FF', // Blue
  '#33FF57', // Green
  '#FF33F5', // Pink
  '#FFD133', // Yellow
  '#33FFF5', // Cyan
  '#A133FF', // Purple
  '#FF8C33', // Orange
  '#33FF8C', // Mint
  '#FF3333', // Red
  '#3333FF', // Deep Blue
  '#8CFF33', // Lime
];

/**
 * Generate a unique 4-character session code
 */
const generateSessionCode = async (): Promise<string> => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Exclude similar chars (0,O,1,I)
  let code: string;
  let attempts = 0;
  const maxAttempts = 10;

  do {
    code = '';
    const bytes = randomBytes(4);
    for (let i = 0; i < 4; i++) {
      code += chars[bytes[i] % chars.length];
    }

    // Check if code is unique
    const existing = await TableSession.findOne({ sessionCode: code });
    if (!existing) {
      return code;
    }

    attempts++;
  } while (attempts < maxAttempts);

  // Fallback: use timestamp-based code
  return Date.now().toString(36).toUpperCase().slice(-4);
};

/**
 * Generate a participant ID (UUID-like)
 */
const generateParticipantId = (): string => {
  return randomBytes(16).toString('hex');
};

/**
 * Get a color for a new participant
 */
const getParticipantColor = (existingParticipants: IParticipant[]): string => {
  const usedColors = existingParticipants.map((p) => p.color);
  const availableColor = PARTICIPANT_COLORS.find((c) => !usedColors.includes(c));
  return availableColor || PARTICIPANT_COLORS[existingParticipants.length % PARTICIPANT_COLORS.length];
};

/**
 * Generate display name for participant
 */
const generateDisplayName = (existingParticipants: IParticipant[], customName?: string): string => {
  if (customName && customName.trim()) {
    return customName.trim().slice(0, 50);
  }
  return `Client ${existingParticipants.length + 1}`;
};

// ============================================================================
// Session Management Functions
// ============================================================================

/**
 * Join or create a table session
 */
export const joinOrCreateSession = async (data: JoinSessionData): Promise<JoinSessionResult> => {
  const { restaurantId, tableNumber, participantId, displayName, customerId } = data;

  // Validate restaurant exists
  const restaurant = await Restaurant.findById(restaurantId);
  if (!restaurant) {
    throw new ApiError(404, 'Restaurant non trouvé');
  }

  // Look for existing active session for this table
  let session = await TableSession.findOne({
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
    tableNumber,
    status: { $in: ['active', 'ordering', 'locked'] },
  });

  let isNewSession = false;
  let participant: IParticipant;

  if (session) {
    // Check if participant is already in session (reconnection)
    const existingParticipant = session.participants.find(
      (p) => p.participantId === participantId
    );

    if (existingParticipant) {
      // Reconnection: update connection status
      existingParticipant.isConnected = true;
      existingParticipant.lastActiveAt = new Date();
      await session.save();

      participant = existingParticipant;
      logger.info('Participant reconnected to session', {
        sessionCode: session.sessionCode,
        participantId,
      });
    } else {
      // New participant joining existing session
      const newParticipantId = participantId || generateParticipantId();
      participant = {
        participantId: newParticipantId,
        customerId: customerId ? new mongoose.Types.ObjectId(customerId) : undefined,
        displayName: generateDisplayName(session.participants, displayName),
        color: getParticipantColor(session.participants),
        isHost: false,
        isConnected: true,
        isReady: false,
        joinedAt: new Date(),
        lastActiveAt: new Date(),
      };

      session.participants.push(participant);
      session.lastActivityAt = new Date();
      await session.save();

      logger.info('New participant joined session', {
        sessionCode: session.sessionCode,
        participantId: newParticipantId,
      });
    }
  } else {
    // Create new session
    isNewSession = true;
    const sessionCode = await generateSessionCode();
    const newParticipantId = participantId || generateParticipantId();

    participant = {
      participantId: newParticipantId,
      customerId: customerId ? new mongoose.Types.ObjectId(customerId) : undefined,
      displayName: generateDisplayName([], displayName),
      color: PARTICIPANT_COLORS[0],
      isHost: true,
      isConnected: true,
      isReady: false,
      joinedAt: new Date(),
      lastActiveAt: new Date(),
    };

    session = new TableSession({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      tableNumber,
      sessionCode,
      status: 'active',
      participants: [participant],
      hostParticipantId: newParticipantId,
      sharedCart: [],
      cartSubtotal: 0,
      orderNotes: '',
    });

    await session.save();

    logger.info('New table session created', {
      sessionCode,
      restaurantId,
      tableNumber,
      hostParticipantId: newParticipantId,
    });
  }

  return {
    sessionCode: session.sessionCode,
    sessionId: session._id.toString(),
    participant,
    isNewSession,
    session,
  };
};

/**
 * Get session by code
 */
export const getSessionByCode = async (
  sessionCode: string,
  participantId?: string
): Promise<ITableSession> => {
  const session = await TableSession.findOne({
    sessionCode: sessionCode.toUpperCase(),
  });

  if (!session) {
    throw new ApiError(404, 'Session non trouvée');
  }

  // If participantId provided, verify they are in the session
  if (participantId) {
    const participant = session.participants.find((p) => p.participantId === participantId);
    if (!participant) {
      throw new ApiError(403, 'Vous ne faites pas partie de cette session');
    }
  }

  return session;
};

/**
 * Get active session for a table
 */
export const getActiveSessionForTable = async (
  restaurantId: string,
  tableNumber: string
): Promise<ITableSession | null> => {
  return TableSession.findOne({
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
    tableNumber,
    status: { $in: ['active', 'ordering', 'locked'] },
  });
};

// ============================================================================
// Cart Management Functions
// ============================================================================

/**
 * Add item to shared cart
 */
export const addCartItem = async (
  sessionCode: string,
  data: AddCartItemData
): Promise<{ session: ITableSession; item: ISharedCartItem }> => {
  const { participantId, dishId, quantity, selectedOptions, notes } = data;

  const session = await getSessionByCode(sessionCode, participantId);

  // Verify session is not locked or submitted
  if (session.status === 'locked') {
    throw new ApiError(400, 'Le panier est verrouillé');
  }
  if (session.status === 'submitted' || session.status === 'closed') {
    throw new ApiError(400, 'Cette session est terminée');
  }

  // Fetch dish for validation and pricing
  const dish = await Dish.findById(dishId);
  if (!dish) {
    throw new ApiError(404, 'Plat non trouvé');
  }
  if (!dish.isAvailable) {
    throw new ApiError(400, 'Ce plat n\'est pas disponible');
  }

  // Calculate price
  const basePrice = dish.price;
  const optionsPrice = selectedOptions?.reduce((sum, opt) => sum + (opt.priceModifier || 0), 0) || 0;
  const unitPrice = basePrice + optionsPrice;
  const totalPrice = unitPrice * quantity;

  // Create cart item
  const itemId = generateParticipantId(); // Use same generator for unique ID
  const newItem: ISharedCartItem = {
    itemId,
    participantId,
    dishId: new mongoose.Types.ObjectId(dishId),
    dishName: typeof dish.name === 'string' ? dish.name : dish.name.fr || dish.name.en || 'Plat',
    dishImage: dish.image,
    quantity,
    selectedOptions: selectedOptions || [],
    notes,
    unitPrice,
    totalPrice,
    addedAt: new Date(),
    updatedAt: new Date(),
  };

  // Check for existing item with same dish and options (merge quantities)
  const existingItemIndex = session.sharedCart.findIndex(
    (item) =>
      item.participantId === participantId &&
      item.dishId.toString() === dishId &&
      JSON.stringify(item.selectedOptions) === JSON.stringify(selectedOptions || [])
  );

  if (existingItemIndex >= 0) {
    // Merge quantities
    session.sharedCart[existingItemIndex].quantity += quantity;
    session.sharedCart[existingItemIndex].totalPrice =
      session.sharedCart[existingItemIndex].unitPrice * session.sharedCart[existingItemIndex].quantity;
    session.sharedCart[existingItemIndex].updatedAt = new Date();

    await session.save();

    logger.info('Cart item quantity merged', {
      sessionCode,
      itemId: session.sharedCart[existingItemIndex].itemId,
      newQuantity: session.sharedCart[existingItemIndex].quantity,
    });

    return { session, item: session.sharedCart[existingItemIndex] };
  }

  // Add new item
  session.sharedCart.push(newItem);
  session.status = 'ordering';
  await session.save();

  logger.info('Cart item added', {
    sessionCode,
    itemId,
    dishId,
    participantId,
  });

  return { session, item: newItem };
};

/**
 * Update cart item
 */
export const updateCartItem = async (
  sessionCode: string,
  itemId: string,
  data: UpdateCartItemData
): Promise<{ session: ITableSession; item: ISharedCartItem }> => {
  const { participantId, quantity, notes } = data;

  const session = await getSessionByCode(sessionCode, participantId);

  // Verify session status
  if (session.status === 'locked') {
    throw new ApiError(400, 'Le panier est verrouillé');
  }
  if (session.status === 'submitted' || session.status === 'closed') {
    throw new ApiError(400, 'Cette session est terminée');
  }

  // Find item
  const itemIndex = session.sharedCart.findIndex((item) => item.itemId === itemId);
  if (itemIndex === -1) {
    throw new ApiError(404, 'Article non trouvé');
  }

  const item = session.sharedCart[itemIndex];

  // Verify ownership (owner or host can modify)
  const isOwner = item.participantId === participantId;
  const isHost = session.hostParticipantId === participantId;
  if (!isOwner && !isHost) {
    throw new ApiError(403, 'Vous ne pouvez pas modifier cet article');
  }

  // Update fields
  if (quantity !== undefined) {
    if (quantity < 1) {
      throw new ApiError(400, 'La quantité doit être au moins 1');
    }
    item.quantity = quantity;
    item.totalPrice = item.unitPrice * quantity;
  }

  if (notes !== undefined) {
    item.notes = notes;
  }

  item.updatedAt = new Date();
  await session.save();

  logger.info('Cart item updated', {
    sessionCode,
    itemId,
    updatedBy: participantId,
  });

  return { session, item };
};

/**
 * Remove cart item
 */
export const removeCartItem = async (
  sessionCode: string,
  itemId: string,
  participantId: string
): Promise<ITableSession> => {
  const session = await getSessionByCode(sessionCode, participantId);

  // Verify session status
  if (session.status === 'locked') {
    throw new ApiError(400, 'Le panier est verrouillé');
  }
  if (session.status === 'submitted' || session.status === 'closed') {
    throw new ApiError(400, 'Cette session est terminée');
  }

  // Find item
  const itemIndex = session.sharedCart.findIndex((item) => item.itemId === itemId);
  if (itemIndex === -1) {
    throw new ApiError(404, 'Article non trouvé');
  }

  const item = session.sharedCart[itemIndex];

  // Verify ownership (owner or host can remove)
  const isOwner = item.participantId === participantId;
  const isHost = session.hostParticipantId === participantId;
  if (!isOwner && !isHost) {
    throw new ApiError(403, 'Vous ne pouvez pas supprimer cet article');
  }

  // Remove item
  session.sharedCart.splice(itemIndex, 1);

  // If cart is empty, reset status to active
  if (session.sharedCart.length === 0) {
    session.status = 'active';
  }

  await session.save();

  logger.info('Cart item removed', {
    sessionCode,
    itemId,
    removedBy: participantId,
  });

  return session;
};

// ============================================================================
// Participant Management Functions
// ============================================================================

/**
 * Leave session
 */
export const leaveSession = async (
  sessionCode: string,
  participantId: string
): Promise<{ session: ITableSession; newHostId?: string }> => {
  const session = await getSessionByCode(sessionCode, participantId);

  // Find participant
  const participantIndex = session.participants.findIndex(
    (p) => p.participantId === participantId
  );

  if (participantIndex === -1) {
    throw new ApiError(404, 'Participant non trouvé');
  }

  // Mark as disconnected (don't remove, keep for cart items)
  session.participants[participantIndex].isConnected = false;

  let newHostId: string | undefined;

  // If host is leaving and others remain, transfer host
  const isHost = session.hostParticipantId === participantId;
  const connectedParticipants = session.participants.filter(
    (p) => p.isConnected && p.participantId !== participantId
  );

  if (isHost && connectedParticipants.length > 0) {
    // Transfer host to next connected participant
    const newHost = connectedParticipants[0];
    session.hostParticipantId = newHost.participantId;
    newHost.isHost = true;
    session.participants[participantIndex].isHost = false;
    newHostId = newHost.participantId;

    logger.info('Host transferred', {
      sessionCode,
      oldHostId: participantId,
      newHostId,
    });
  }

  // If no connected participants, close session
  if (connectedParticipants.length === 0) {
    session.status = 'closed';
    logger.info('Session closed - no participants remaining', { sessionCode });
  }

  await session.save();

  return { session, newHostId };
};

/**
 * Update participant connection status
 */
export const updateParticipantConnection = async (
  sessionCode: string,
  participantId: string,
  isConnected: boolean
): Promise<ITableSession> => {
  const session = await TableSession.findOne({
    sessionCode: sessionCode.toUpperCase(),
  });

  if (!session) {
    throw new ApiError(404, 'Session non trouvée');
  }

  const participant = session.participants.find((p) => p.participantId === participantId);
  if (participant) {
    participant.isConnected = isConnected;
    participant.lastActiveAt = new Date();
    await session.save();
  }

  return session;
};

// ============================================================================
// Session Status Management
// ============================================================================

/**
 * Update session status (host only)
 */
export const updateSessionStatus = async (
  sessionCode: string,
  participantId: string,
  newStatus: TableSessionStatus
): Promise<ITableSession> => {
  const session = await getSessionByCode(sessionCode, participantId);

  // Only host can change status
  if (session.hostParticipantId !== participantId) {
    throw new ApiError(403, 'Seul l\'hôte peut modifier le statut de la session');
  }

  // Validate status transition
  const validTransitions: Record<TableSessionStatus, TableSessionStatus[]> = {
    active: ['ordering', 'closed'],
    ordering: ['active', 'locked', 'closed'],
    locked: ['ordering', 'submitted', 'closed'],
    submitted: ['closed'],
    closed: [],
  };

  if (!validTransitions[session.status].includes(newStatus)) {
    throw new ApiError(400, `Transition de statut invalide: ${session.status} -> ${newStatus}`);
  }

  session.status = newStatus;

  if (newStatus === 'submitted') {
    session.submittedAt = new Date();
  }

  await session.save();

  logger.info('Session status updated', {
    sessionCode,
    oldStatus: session.status,
    newStatus,
    changedBy: participantId,
  });

  return session;
};

/**
 * Update order notes (any participant)
 */
export const updateOrderNotes = async (
  sessionCode: string,
  participantId: string,
  notes: string
): Promise<ITableSession> => {
  const session = await getSessionByCode(sessionCode, participantId);

  if (session.status === 'submitted' || session.status === 'closed') {
    throw new ApiError(400, 'Cette session est terminée');
  }

  session.orderNotes = notes.slice(0, 500);
  await session.save();

  return session;
};

// ============================================================================
// Ready Status Management
// ============================================================================

export interface ToggleReadyResult {
  session: ITableSession;
  isReady: boolean;
  readyCount: number;
  totalCount: number;
}

/**
 * Toggle participant ready status
 */
export const toggleReady = async (
  sessionCode: string,
  participantId: string
): Promise<ToggleReadyResult> => {
  const session = await getSessionByCode(sessionCode, participantId);

  if (session.status === 'submitted' || session.status === 'closed') {
    throw new ApiError(400, 'Cette session est terminée');
  }

  const participant = session.participants.find((p) => p.participantId === participantId);
  if (!participant) {
    throw new ApiError(404, 'Participant non trouvé');
  }

  // Toggle ready status
  participant.isReady = !participant.isReady;
  participant.lastActiveAt = new Date();
  await session.save();

  // Calculate ready counts
  const connectedParticipants = session.participants.filter((p) => p.isConnected);
  const readyCount = connectedParticipants.filter((p) => p.isReady).length;
  const totalCount = connectedParticipants.length;

  logger.info('Participant ready status toggled', {
    sessionCode,
    participantId,
    isReady: participant.isReady,
    readyCount,
    totalCount,
  });

  return {
    session,
    isReady: participant.isReady,
    readyCount,
    totalCount,
  };
};

// ============================================================================
// Quick Messages
// ============================================================================

export type QuickMessageType =
  | 'wave'
  | 'ready'
  | 'wait'
  | 'add_more'
  | 'question'
  | 'thumbs_up'
  | 'custom';

export interface SendQuickMessageData {
  participantId: string;
  messageType: QuickMessageType;
  customText?: string;
}

export interface QuickMessageResult {
  session: ITableSession;
  message: {
    messageId: string;
    participantId: string;
    messageType: QuickMessageType;
    customText?: string;
    sentBy: {
      participantId: string;
      displayName: string;
      color: string;
    };
    sentAt: Date;
  };
}

/**
 * Send a quick message to all participants
 */
export const sendQuickMessage = async (
  sessionCode: string,
  data: SendQuickMessageData
): Promise<QuickMessageResult> => {
  const { participantId, messageType, customText } = data;

  const session = await getSessionByCode(sessionCode, participantId);

  if (session.status === 'submitted' || session.status === 'closed') {
    throw new ApiError(400, 'Cette session est terminée');
  }

  const participant = session.participants.find((p) => p.participantId === participantId);
  if (!participant) {
    throw new ApiError(404, 'Participant non trouvé');
  }

  // Update last active
  participant.lastActiveAt = new Date();
  await session.save();

  // Create message object (not stored in DB, just for WebSocket broadcast)
  const message = {
    messageId: generateParticipantId(), // Use same generator for unique ID
    participantId,
    messageType,
    customText: customText?.slice(0, 100),
    sentBy: {
      participantId: participant.participantId,
      displayName: participant.displayName,
      color: participant.color,
    },
    sentAt: new Date(),
  };

  logger.info('Quick message sent', {
    sessionCode,
    participantId,
    messageType,
  });

  return { session, message };
};

// ============================================================================
// Order Submission
// ============================================================================

import { Order, type IOrderItem } from '../models/Order.js';

export interface SubmitOrderData {
  participantId: string;
  paymentMode: 'together' | 'split';
  tipPercentage?: number;
  orderNotes?: string;
}

export interface SubmitOrderResult {
  order: {
    _id: string;
    orderNumber: string;
    total: number;
    status: string;
  };
  session: ITableSession;
  participantShares: Array<{
    participantId: string;
    displayName: string;
    color: string;
    subtotal: number;
    tipAmount: number;
    total: number;
    items: Array<{
      dishName: string;
      quantity: number;
      totalPrice: number;
    }>;
  }>;
}

/**
 * Submit order from table session
 */
export const submitOrder = async (
  sessionCode: string,
  data: SubmitOrderData
): Promise<SubmitOrderResult> => {
  const { participantId, paymentMode, tipPercentage = 0, orderNotes } = data;

  const session = await getSessionByCode(sessionCode, participantId);

  // Verify session can be submitted
  if (session.status === 'submitted' || session.status === 'closed') {
    throw new ApiError(400, 'Cette commande a déjà été soumise');
  }

  if (session.sharedCart.length === 0) {
    throw new ApiError(400, 'Le panier est vide');
  }

  // Only host can submit (or anyone if solo)
  const connectedCount = session.participants.filter((p) => p.isConnected).length;
  if (connectedCount > 1 && session.hostParticipantId !== participantId) {
    throw new ApiError(403, 'Seul l\'hôte peut soumettre la commande');
  }

  // Convert shared cart items to order items
  const orderItems: IOrderItem[] = session.sharedCart.map((cartItem) => ({
    dishId: cartItem.dishId,
    name: cartItem.dishName,
    price: cartItem.unitPrice,
    quantity: cartItem.quantity,
    options: cartItem.selectedOptions.flatMap((opt) =>
      opt.choices.map((choice) => ({
        name: `${opt.optionName}: ${choice.name}`,
        price: choice.priceModifier,
      }))
    ),
    specialInstructions: cartItem.notes,
    subtotal: cartItem.totalPrice,
  }));

  const subtotal = session.cartSubtotal;
  const tipAmount = Math.round(subtotal * tipPercentage / 100);
  const total = subtotal + tipAmount;

  // Create order
  const order = new Order({
    restaurantId: session.restaurantId,
    tableNumber: session.tableNumber,
    items: orderItems,
    subtotal,
    tax: 0, // No tax for XOF typically
    total,
    status: 'pending',
    paymentStatus: 'pending',
    specialInstructions: orderNotes || session.orderNotes,
    fulfillmentType: 'dine-in',
    isScheduled: false,
  });

  await order.save();

  // Update session
  session.status = 'submitted';
  session.orderId = order._id;
  session.submittedAt = new Date();
  await session.save();

  // Calculate participant shares
  const participantShares = session.participants
    .filter((p) => p.isConnected)
    .map((p) => {
      const participantItems = session.sharedCart.filter(
        (item) => item.participantId === p.participantId
      );
      const participantSubtotal = participantItems.reduce(
        (sum, item) => sum + item.totalPrice,
        0
      );
      const participantTip = Math.round(participantSubtotal * tipPercentage / 100);

      return {
        participantId: p.participantId,
        displayName: p.displayName,
        color: p.color,
        subtotal: participantSubtotal,
        tipAmount: participantTip,
        total: participantSubtotal + participantTip,
        items: participantItems.map((item) => ({
          dishName: item.dishName,
          quantity: item.quantity,
          totalPrice: item.totalPrice,
        })),
      };
    });

  logger.info('Order submitted from table session', {
    sessionCode,
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    total,
    participantCount: participantShares.length,
    paymentMode,
  });

  return {
    order: {
      _id: order._id.toString(),
      orderNumber: order.orderNumber,
      total: order.total,
      status: order.status,
    },
    session,
    participantShares,
  };
};

// ============================================================================
// Export all functions
// ============================================================================

export const tableSessionService = {
  joinOrCreateSession,
  getSessionByCode,
  getActiveSessionForTable,
  addCartItem,
  updateCartItem,
  removeCartItem,
  leaveSession,
  updateParticipantConnection,
  updateSessionStatus,
  updateOrderNotes,
  toggleReady,
  sendQuickMessage,
  submitOrder,
};

export default tableSessionService;
