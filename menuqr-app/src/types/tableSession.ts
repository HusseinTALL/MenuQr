/**
 * Table Session Types for Shared Cart / Group Ordering
 */

import type { SelectedOption } from './cart';

/**
 * Session status
 */
export type TableSessionStatus = 'active' | 'ordering' | 'locked' | 'submitted' | 'closed';

/**
 * Participant in a table session
 */
export interface Participant {
  participantId: string;
  customerId?: string;
  displayName: string;
  color: string;
  isHost: boolean;
  isConnected: boolean;
  isReady: boolean;
  joinedAt: string;
  lastActiveAt: string;
}

/**
 * Shared cart item
 */
export interface SharedCartItem {
  itemId: string;
  participantId: string;
  dishId: string;
  dishName: string;
  dishImage?: string;
  quantity: number;
  selectedOptions: SelectedOption[];
  notes?: string;
  unitPrice: number;
  totalPrice: number;
  addedAt: string;
  updatedAt: string;
}

/**
 * Full table session
 */
export interface TableSession {
  _id: string;
  restaurantId: string;
  tableNumber: string;
  tableId?: string;
  sessionCode: string;
  status: TableSessionStatus;
  participants: Participant[];
  hostParticipantId: string;
  sharedCart: SharedCartItem[];
  cartSubtotal: number;
  orderNotes: string;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string;
  expiresAt: string;
  orderId?: string;
  submittedAt?: string;
}

/**
 * Join session request
 */
export interface JoinSessionRequest {
  restaurantId: string;
  tableNumber: string;
  participantId?: string;
  displayName?: string;
  customerId?: string;
}

/**
 * Join session response
 */
export interface JoinSessionResponse {
  sessionCode: string;
  sessionId: string;
  participant: Participant;
  isNewSession: boolean;
  session: TableSession;
}

/**
 * Add cart item request
 */
export interface AddCartItemRequest {
  participantId: string;
  dishId: string;
  quantity: number;
  selectedOptions?: SelectedOption[];
  notes?: string;
}

/**
 * Update cart item request
 */
export interface UpdateCartItemRequest {
  participantId: string;
  quantity?: number;
  notes?: string;
}

/**
 * Participant info for events
 */
export interface ParticipantInfo {
  participantId: string;
  displayName: string;
  color: string;
}

// ============================================
// WebSocket Event Payloads
// ============================================

export interface ParticipantJoinedEvent {
  participant: Participant;
  participantCount: number;
}

export interface ParticipantLeftEvent {
  participantId: string;
  newHostId?: string;
  participantCount: number;
}

export interface CartItemAddedEvent {
  item: SharedCartItem;
  addedBy: ParticipantInfo | null;
  cartSubtotal: number;
}

export interface CartItemUpdatedEvent {
  itemId: string;
  item: SharedCartItem;
  updatedBy: ParticipantInfo | null;
  cartSubtotal: number;
}

export interface CartItemRemovedEvent {
  itemId: string;
  removedBy: ParticipantInfo | null;
  cartSubtotal: number;
}

export interface CartSyncEvent {
  sharedCart: SharedCartItem[];
  cartSubtotal: number;
  participants: Participant[];
  status: TableSessionStatus;
}

export interface SessionStatusChangedEvent {
  status: TableSessionStatus;
  changedBy: ParticipantInfo | null;
}

export interface ParticipantReadyEvent {
  participantId: string;
  isReady: boolean;
  readyCount: number;
  totalCount: number;
}

export interface QuickMessageEvent {
  messageId: string;
  participantId: string;
  messageType: QuickMessageType;
  customText?: string;
  sentBy: ParticipantInfo;
  sentAt: string;
}

export type QuickMessageType =
  | 'wave'
  | 'ready'
  | 'wait'
  | 'add_more'
  | 'question'
  | 'thumbs_up'
  | 'custom';
