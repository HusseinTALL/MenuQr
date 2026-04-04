/**
 * Table Session Routes for MenuQR
 * Handles shared cart / group ordering functionality
 */

import { Router } from 'express';
import tableSessionController from '../controllers/tableSessionController.js';

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Table Sessions
 *   description: Shared cart and group ordering endpoints
 */

// Join or create a table session
router.post('/join', tableSessionController.joinSession);

// Get session by code
router.get('/:sessionCode', tableSessionController.getSession);

// Cart operations
router.post('/:sessionCode/cart', tableSessionController.addCartItem);
router.put('/:sessionCode/cart/:itemId', tableSessionController.updateCartItem);
router.delete('/:sessionCode/cart/:itemId', tableSessionController.removeCartItem);

// Session management
router.post('/:sessionCode/leave', tableSessionController.leaveSession);
router.put('/:sessionCode/status', tableSessionController.updateSessionStatus);
router.put('/:sessionCode/notes', tableSessionController.updateOrderNotes);

// Ready status and messaging
router.post('/:sessionCode/ready', tableSessionController.toggleReady);
router.post('/:sessionCode/messages', tableSessionController.sendQuickMessage);

// Order submission
router.post('/:sessionCode/submit', tableSessionController.submitOrder);

export default router;
