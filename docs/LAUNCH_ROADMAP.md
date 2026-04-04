# MenuQR Launch Roadmap: From Prototype to Production

> **Current State:** Prototype with code coverage, NOT production-ready
> **Target State:** Launchable product that can handle real users and real money
> **Estimated Total Effort:** 120-150 hours of focused work

---

## The Truth About Where We Are

| What Exists | What's Missing |
|-------------|----------------|
| 39 models defined | Data integrity guarantees |
| 82 views built | Tested user flows |
| Auth middleware | Secure credential management |
| Stripe code | Working payment flow |
| Rate limiting | Proper security hardening |
| Socket.IO setup | Failure recovery |
| API endpoints | Edge case handling |

**Honest Assessment:** ~30-40% truly production-ready

---

## Phase 0: Stop the Bleeding (Day 1-2)
**Goal:** Prevent immediate security disasters

### 0.1 Credential Rotation (URGENT - 2 hours)
```bash
# These are exposed in git history:
- Cloudinary API key/secret
- Orange SMS credentials
- Twilio credentials
- Any MongoDB passwords
```

**Actions:**
- [ ] Rotate ALL API keys in third-party dashboards
- [ ] Generate new secrets
- [ ] Update production environment (if any)
- [ ] Add `.env` to `.gitignore` (verify it's there)
- [ ] Run `git filter-branch` or BFG to remove secrets from history

### 0.2 Remove Insecure Defaults (1 hour)

**File:** `menuqr-api/src/config/env.ts`
```typescript
// BEFORE (dangerous)
JWT_SECRET: process.env.JWT_SECRET || 'your-secret-key',

// AFTER (fail-fast)
JWT_SECRET: process.env.JWT_SECRET || (() => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return 'dev-only-secret-do-not-use-in-prod';
})(),
```

**Do this for:**
- [ ] JWT_SECRET
- [ ] JWT_REFRESH_SECRET
- [ ] JWT_DRIVER_SECRET
- [ ] MONGODB_URI
- [ ] SESSION_SECRET

### 0.3 Hardcoded Credentials (30 min)

**File:** `menuqr-api/src/config/database.ts`
- [ ] Remove hardcoded MongoDB credentials
- [ ] Require MONGODB_URI environment variable

---

## Phase 1: Security Foundation (Week 1)
**Goal:** Fix critical vulnerabilities that could sink the business

### 1.1 Fix IDOR Vulnerabilities (4 hours)

**What:** Any authenticated user can modify ANY restaurant's data

**Files to fix:**
1. `menuqr-api/src/controllers/dishController.ts`
2. `menuqr-api/src/controllers/categoryController.ts`
3. `menuqr-api/src/controllers/deliveryDriverController.ts`

**Pattern to implement:**
```typescript
// BEFORE (vulnerable)
export const updateDish = async (req: Request, res: Response) => {
  const dish = await Dish.findByIdAndUpdate(req.params.id, req.body);
  // Anyone can update any dish!
};

// AFTER (secure)
export const updateDish = async (req: Request, res: Response) => {
  const dish = await Dish.findById(req.params.id).populate('category');

  if (!dish) {
    return res.status(404).json({ error: 'Dish not found' });
  }

  // Verify ownership
  const category = await Category.findById(dish.category);
  if (category?.restaurant.toString() !== req.user.restaurantId) {
    return res.status(403).json({ error: 'Not authorized to modify this dish' });
  }

  // Now safe to update
  const updated = await Dish.findByIdAndUpdate(req.params.id, allowedFields);
};
```

### 1.2 Fix Field Injection (3 hours)

**What:** Attackers can inject fields like `isAdmin: true` via spread operators

**Files to fix:** All controllers using `...req.body`

**Pattern:**
```typescript
// BEFORE (vulnerable)
const restaurant = new Restaurant({ ...req.body });

// AFTER (secure)
const { name, description, address, phone, email } = req.body;
const restaurant = new Restaurant({
  name,
  description,
  address,
  phone,
  email,
  owner: req.user._id  // Set by system, not user
});
```

### 1.3 Guest PIN Rate Limiting (3 hours)

**What:** 4-digit PIN = 10,000 combinations = brute-forceable in minutes

**File:** `menuqr-api/src/controllers/hotelGuestController.ts`

**Implementation:**
```typescript
import rateLimit from 'express-rate-limit';

const pinRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts
  message: { error: 'Too many PIN attempts. Try again in 15 minutes.' },
  keyGenerator: (req) => `pin:${req.params.roomId}:${req.ip}`,
});

// Also implement progressive lockout
const lockoutMiddleware = async (req, res, next) => {
  const attempts = await redis.get(`pin_attempts:${req.params.roomId}`);
  if (attempts >= 10) {
    return res.status(423).json({
      error: 'Room locked due to too many failed attempts. Contact front desk.'
    });
  }
  next();
};
```

### 1.4 Fix Token Blacklist Fail-Open (4 hours)

**What:** If database errors, revoked tokens still work

**File:** `menuqr-api/src/middleware/auth.ts`

**Current (dangerous):**
```typescript
catch (error) {
  logger.error('Error checking token blacklist', error);
  return false; // Attacker's revoked token works!
}
```

**Fixed (with circuit breaker):**
```typescript
import CircuitBreaker from 'opossum';

const blacklistBreaker = new CircuitBreaker(checkBlacklist, {
  timeout: 3000,
  errorThresholdPercentage: 50,
  resetTimeout: 30000,
});

// When circuit is open, fail CLOSED (deny access)
blacklistBreaker.fallback(() => true); // true = IS blacklisted = deny

const isTokenBlacklisted = async (token: string): Promise<boolean> => {
  return blacklistBreaker.fire(token);
};
```

### 1.5 Race Condition in Stock (4 hours)

**What:** Two concurrent orders can both pass stock check, causing overselling

**File:** `menuqr-api/src/services/orderService.ts`

**Fix with MongoDB transactions:**
```typescript
const createOrder = async (orderData) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Lock and check stock atomically
    for (const item of orderData.items) {
      const dish = await Dish.findOneAndUpdate(
        {
          _id: item.dishId,
          stock: { $gte: item.quantity } // Only if enough stock
        },
        { $inc: { stock: -item.quantity } },
        { session, new: true }
      );

      if (!dish) {
        throw new Error(`Insufficient stock for ${item.name}`);
      }
    }

    const order = await Order.create([orderData], { session });
    await session.commitTransaction();
    return order;

  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};
```

### 1.6 CSRF Token Implementation (4 hours)

**What:** State-changing requests need explicit CSRF protection

**Implementation:**
```typescript
// Generate CSRF token on login
const csrfToken = crypto.randomBytes(32).toString('hex');
res.cookie('csrf_token', csrfToken, {
  httpOnly: false, // JS needs to read it
  secure: true,
  sameSite: 'strict'
});

// Middleware to verify
const csrfMiddleware = (req, res, next) => {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    const cookieToken = req.cookies.csrf_token;
    const headerToken = req.headers['x-csrf-token'];

    if (!cookieToken || cookieToken !== headerToken) {
      return res.status(403).json({ error: 'Invalid CSRF token' });
    }
  }
  next();
};
```

---

## Phase 2: Payment That Actually Works (Week 2)
**Goal:** Customers can pay, you can collect money

### 2.1 Stripe Integration for Orders (16 hours)

**Files to create/modify:**
- `menuqr-api/src/services/stripeService.ts`
- `menuqr-api/src/controllers/paymentController.ts`
- `menuqr-api/src/routes/paymentRoutes.ts`
- `menuqr-api/src/webhooks/stripeWebhook.ts`

**Core Flow:**
```typescript
// 1. Create Payment Intent when order submitted
const createPaymentIntent = async (order: IOrder) => {
  const paymentIntent = await stripe.paymentIntents.create({
    amount: Math.round(order.total * 100), // cents
    currency: 'xof', // or 'eur'
    metadata: {
      orderId: order._id.toString(),
      restaurantId: order.restaurant.toString(),
    },
  });

  // Save to order
  order.paymentIntentId = paymentIntent.id;
  order.paymentStatus = 'pending';
  await order.save();

  return paymentIntent.client_secret;
};

// 2. Webhook handler for payment confirmation
const handleStripeWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const event = stripe.webhooks.constructEvent(
    req.body,
    sig,
    process.env.STRIPE_WEBHOOK_SECRET
  );

  switch (event.type) {
    case 'payment_intent.succeeded':
      await handlePaymentSuccess(event.data.object);
      break;
    case 'payment_intent.payment_failed':
      await handlePaymentFailure(event.data.object);
      break;
  }

  res.json({ received: true });
};

// 3. Update order on payment success
const handlePaymentSuccess = async (paymentIntent) => {
  const order = await Order.findOne({
    paymentIntentId: paymentIntent.id
  });

  if (!order) {
    logger.error('Order not found for payment', { paymentIntentId: paymentIntent.id });
    return;
  }

  order.paymentStatus = 'paid';
  order.status = 'confirmed';
  await order.save();

  // Notify restaurant
  socketService.emit(`restaurant:${order.restaurant}`, 'new_order', order);

  // Send confirmation email
  await emailService.sendOrderConfirmation(order);
};
```

### 2.2 Subscription Billing (8 hours)

**What:** Restaurant owners pay monthly fees

```typescript
// Create subscription for restaurant
const createSubscription = async (restaurantId, planId, paymentMethodId) => {
  const restaurant = await Restaurant.findById(restaurantId).populate('owner');

  // Create or get Stripe customer
  let customerId = restaurant.owner.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: restaurant.owner.email,
      name: restaurant.owner.name,
      metadata: { restaurantId: restaurantId.toString() }
    });
    customerId = customer.id;
    await User.findByIdAndUpdate(restaurant.owner._id, { stripeCustomerId: customerId });
  }

  // Attach payment method
  await stripe.paymentMethods.attach(paymentMethodId, { customer: customerId });
  await stripe.customers.update(customerId, {
    invoice_settings: { default_payment_method: paymentMethodId }
  });

  // Create subscription
  const subscription = await stripe.subscriptions.create({
    customer: customerId,
    items: [{ price: planId }],
    metadata: { restaurantId: restaurantId.toString() }
  });

  // Update local subscription record
  await Subscription.findOneAndUpdate(
    { restaurant: restaurantId },
    {
      stripeSubscriptionId: subscription.id,
      status: subscription.status,
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
    },
    { upsert: true }
  );

  return subscription;
};
```

### 2.3 Payment Tests (4 hours)

```typescript
describe('Payment Flow', () => {
  it('should create payment intent for order', async () => {
    const order = await createTestOrder();
    const clientSecret = await paymentService.createPaymentIntent(order);

    expect(clientSecret).toBeDefined();
    expect(order.paymentStatus).toBe('pending');
  });

  it('should update order on successful payment webhook', async () => {
    const order = await createTestOrder();
    await paymentService.createPaymentIntent(order);

    // Simulate webhook
    const webhookPayload = createStripeWebhookPayload('payment_intent.succeeded', {
      id: order.paymentIntentId,
    });

    await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', generateSignature(webhookPayload))
      .send(webhookPayload)
      .expect(200);

    const updatedOrder = await Order.findById(order._id);
    expect(updatedOrder.paymentStatus).toBe('paid');
    expect(updatedOrder.status).toBe('confirmed');
  });

  it('should handle payment failure gracefully', async () => {
    // Test failed payment flow
  });

  it('should prevent duplicate payments', async () => {
    // Test idempotency
  });
});
```

---

## Phase 3: Make It Not Break (Week 3)
**Goal:** System survives real-world conditions

### 3.1 Database Indexes (2 hours)

**File:** `menuqr-api/scripts/migrations/002_add_indexes.ts`

```typescript
// Critical indexes for performance
await Order.collection.createIndex({ restaurant: 1, createdAt: -1 });
await Order.collection.createIndex({ status: 1, restaurant: 1 });
await Order.collection.createIndex({ paymentIntentId: 1 }, { unique: true, sparse: true });

await Dish.collection.createIndex({ category: 1, isAvailable: 1 });
await Dish.collection.createIndex({ restaurant: 1, name: 'text' });

await Reservation.collection.createIndex({ restaurant: 1, date: 1, status: 1 });
await Reservation.collection.createIndex({ customer: 1, status: 1 });

await Delivery.collection.createIndex({ driver: 1, status: 1 });
await Delivery.collection.createIndex({ restaurant: 1, status: 1, createdAt: -1 });

await Customer.collection.createIndex({ email: 1 }, { unique: true });
await Customer.collection.createIndex({ phone: 1 }, { unique: true, sparse: true });
```

### 3.2 Error Recovery & Resilience (8 hours)

**Circuit Breakers for External Services:**
```typescript
// services/resilience.ts
import CircuitBreaker from 'opossum';

const createBreaker = (fn: Function, name: string) => {
  return new CircuitBreaker(fn, {
    timeout: 5000,
    errorThresholdPercentage: 50,
    resetTimeout: 30000,
    name,
  });
};

export const emailBreaker = createBreaker(sendEmail, 'email');
export const smsBreaker = createBreaker(sendSMS, 'sms');
export const stripeBreaker = createBreaker(stripeCall, 'stripe');

// Usage
await emailBreaker.fire(emailData).catch(fallback);
```

**Retry Logic:**
```typescript
const withRetry = async (fn, maxAttempts = 3, delay = 1000) => {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === maxAttempts) throw error;

      const backoff = delay * Math.pow(2, attempt - 1);
      await new Promise(resolve => setTimeout(resolve, backoff));
    }
  }
};

// Usage
await withRetry(() => emailService.send(email), 3, 1000);
```

### 3.3 Graceful Degradation (4 hours)

```typescript
// If email fails, queue for later
const sendOrderConfirmation = async (order: IOrder) => {
  try {
    await emailBreaker.fire({ type: 'order_confirmation', order });
  } catch (error) {
    // Queue for retry
    await EmailQueue.create({
      type: 'order_confirmation',
      data: { orderId: order._id },
      attempts: 0,
      nextAttempt: new Date(Date.now() + 60000),
    });

    // Don't fail the order - email is not critical path
    logger.warn('Email queued for retry', { orderId: order._id });
  }
};
```

### 3.4 Health Checks (2 hours)

```typescript
// routes/health.ts
router.get('/health', async (req, res) => {
  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      database: await checkMongoDB(),
      redis: await checkRedis(),
      stripe: await checkStripe(),
    },
  };

  const allHealthy = Object.values(health.services).every(s => s.status === 'ok');

  res.status(allHealthy ? 200 : 503).json(health);
});

router.get('/health/ready', async (req, res) => {
  // Readiness - can accept traffic?
  const ready = await mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ ready });
});

router.get('/health/live', (req, res) => {
  // Liveness - is process alive?
  res.json({ alive: true });
});
```

---

## Phase 4: Test Critical Paths (Week 4)
**Goal:** Confidence that core flows work

### 4.1 Order Flow Tests (8 hours)

```typescript
describe('Order Flow E2E', () => {
  it('complete order: browse -> add to cart -> checkout -> pay -> confirm', async () => {
    // 1. Customer browses menu
    const menu = await api.get('/restaurants/test-resto/menu');
    expect(menu.categories.length).toBeGreaterThan(0);

    // 2. Add items to cart (frontend state)
    const cart = [
      { dishId: menu.categories[0].dishes[0]._id, quantity: 2 },
    ];

    // 3. Create order
    const order = await api.post('/orders', {
      items: cart,
      fulfillmentType: 'dine_in',
      tableNumber: 5,
    });
    expect(order.status).toBe('pending_payment');

    // 4. Create payment
    const { clientSecret } = await api.post(`/orders/${order._id}/pay`);
    expect(clientSecret).toBeDefined();

    // 5. Simulate Stripe payment (in test mode)
    await stripe.paymentIntents.confirm(order.paymentIntentId, {
      payment_method: 'pm_card_visa',
    });

    // 6. Verify webhook processed
    await waitFor(async () => {
      const updated = await api.get(`/orders/${order._id}`);
      return updated.status === 'confirmed';
    });

    // 7. Restaurant sees order
    const restaurantOrders = await api.get('/admin/orders?status=confirmed');
    expect(restaurantOrders.some(o => o._id === order._id)).toBe(true);
  });

  it('handles payment failure gracefully', async () => {
    const order = await createOrder();

    // Use card that will fail
    await stripe.paymentIntents.confirm(order.paymentIntentId, {
      payment_method: 'pm_card_chargeDeclined',
    });

    const updated = await api.get(`/orders/${order._id}`);
    expect(updated.status).toBe('payment_failed');
    expect(updated.paymentError).toBeDefined();
  });

  it('prevents ordering out-of-stock items', async () => {
    const dish = await Dish.findOneAndUpdate(
      { _id: testDishId },
      { stock: 1, trackStock: true }
    );

    const response = await api.post('/orders', {
      items: [{ dishId: testDishId, quantity: 5 }],
    });

    expect(response.status).toBe(400);
    expect(response.error).toContain('stock');
  });
});
```

### 4.2 Authentication Tests (4 hours)

```typescript
describe('Authentication Security', () => {
  it('locks account after 5 failed attempts', async () => {
    for (let i = 0; i < 5; i++) {
      await api.post('/auth/login', {
        email: 'test@example.com',
        password: 'wrong-password',
      });
    }

    const response = await api.post('/auth/login', {
      email: 'test@example.com',
      password: 'correct-password',
    });

    expect(response.status).toBe(423);
    expect(response.error).toContain('locked');
  });

  it('invalidates token after logout', async () => {
    const { accessToken } = await login();

    await api.post('/auth/logout', {}, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    const response = await api.get('/admin/profile', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    expect(response.status).toBe(401);
  });

  it('prevents IDOR on dish update', async () => {
    const otherRestaurantDish = await createDishForOtherRestaurant();

    const response = await api.put(`/dishes/${otherRestaurantDish._id}`, {
      name: 'Hacked Dish',
    }, { headers: { Authorization: `Bearer ${myToken}` }});

    expect(response.status).toBe(403);
  });
});
```

### 4.3 Load Testing (4 hours)

```javascript
// k6 load test script
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 50 },   // Ramp up
    { duration: '3m', target: 50 },   // Hold
    { duration: '1m', target: 100 },  // Spike
    { duration: '3m', target: 100 },  // Hold spike
    { duration: '1m', target: 0 },    // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% of requests under 500ms
    http_req_failed: ['rate<0.01'],   // Less than 1% errors
  },
};

export default function () {
  // Simulate real user flow
  const menuRes = http.get(`${BASE_URL}/restaurants/test/menu`);
  check(menuRes, { 'menu loaded': (r) => r.status === 200 });

  sleep(Math.random() * 3);

  const orderRes = http.post(`${BASE_URL}/orders`, JSON.stringify({
    items: [{ dishId: 'test-dish', quantity: 1 }],
  }), { headers: { 'Content-Type': 'application/json' }});

  check(orderRes, { 'order created': (r) => r.status === 201 });
}
```

---

## Phase 5: Observability & Operations (Week 5)
**Goal:** Know when things break, fix them fast

### 5.1 Structured Logging (4 hours)

```typescript
// Replace console.log everywhere
import winston from 'winston';

const logger = winston.createLogger({
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  defaultMeta: { service: 'menuqr-api' },
  transports: [
    new winston.transports.Console(),
    // Add file/cloud transport in production
  ],
});

// Contextual logging
const orderLogger = logger.child({ context: 'orders' });

orderLogger.info('Order created', {
  orderId: order._id,
  restaurantId: order.restaurant,
  total: order.total,
  items: order.items.length,
});

orderLogger.error('Payment failed', {
  orderId: order._id,
  error: error.message,
  stripeError: error.code,
});
```

### 5.2 Metrics & Alerts (6 hours)

```typescript
// Custom metrics
import { Counter, Histogram, Gauge } from 'prom-client';

const orderCounter = new Counter({
  name: 'orders_total',
  help: 'Total orders created',
  labelNames: ['restaurant', 'status', 'fulfillment_type'],
});

const paymentDuration = new Histogram({
  name: 'payment_duration_seconds',
  help: 'Payment processing time',
  buckets: [0.1, 0.5, 1, 2, 5],
});

const activeOrders = new Gauge({
  name: 'active_orders',
  help: 'Currently active orders',
  labelNames: ['restaurant'],
});

// Alert rules (for Prometheus/Grafana)
/*
- alert: HighPaymentFailureRate
  expr: rate(payments_failed_total[5m]) / rate(payments_total[5m]) > 0.1
  for: 2m
  labels:
    severity: critical
  annotations:
    summary: "Payment failure rate above 10%"

- alert: HighOrderLatency
  expr: histogram_quantile(0.95, order_duration_seconds) > 5
  for: 5m
  labels:
    severity: warning
*/
```

### 5.3 Runbooks (4 hours)

Create `/docs/runbooks/` with:

```markdown
# Runbook: Payment Processing Failure

## Symptoms
- Customers report payments not going through
- Alert: HighPaymentFailureRate triggered

## Diagnosis
1. Check Stripe dashboard for system status
2. Check API logs: `grep "payment" /var/log/menuqr/api.log | tail -100`
3. Check webhook delivery in Stripe dashboard

## Resolution
### If Stripe is down:
1. Enable "Cash on Delivery" fallback
2. Notify customers via banner
3. Queue orders for manual processing

### If webhook endpoint is failing:
1. Check endpoint health: `curl https://api.menuqr.fr/webhooks/stripe/health`
2. Restart webhook worker: `pm2 restart webhook-worker`
3. Replay failed webhooks from Stripe dashboard

### If database is full:
1. Scale up MongoDB
2. Archive old orders
```

---

## Phase 6: Self-Service Operations (Week 6)
**Goal:** Restaurants can onboard without you touching the database

### 6.1 Restaurant Onboarding Flow (8 hours)

```typescript
// Automated onboarding
const onboardRestaurant = async (registrationData) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // 1. Create user account
    const user = await User.create([{
      email: registrationData.email,
      password: await bcrypt.hash(registrationData.password, 12),
      role: 'owner',
      emailVerified: false,
    }], { session });

    // 2. Create restaurant
    const restaurant = await Restaurant.create([{
      name: registrationData.restaurantName,
      owner: user[0]._id,
      status: 'pending_verification',
      settings: getDefaultSettings(),
    }], { session });

    // 3. Create free subscription
    await Subscription.create([{
      restaurant: restaurant[0]._id,
      plan: 'free',
      status: 'active',
      features: FREE_PLAN_FEATURES,
    }], { session });

    // 4. Create default categories
    await Category.create([
      { name: 'Entrées', restaurant: restaurant[0]._id, order: 1 },
      { name: 'Plats', restaurant: restaurant[0]._id, order: 2 },
      { name: 'Desserts', restaurant: restaurant[0]._id, order: 3 },
      { name: 'Boissons', restaurant: restaurant[0]._id, order: 4 },
    ], { session });

    await session.commitTransaction();

    // 5. Send verification email
    await emailService.sendVerificationEmail(user[0]);

    // 6. Track in analytics
    analytics.track('restaurant_registered', {
      restaurantId: restaurant[0]._id,
      plan: 'free',
    });

    return { user: user[0], restaurant: restaurant[0] };

  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};
```

### 6.2 Restaurant Offboarding (4 hours)

```typescript
const offboardRestaurant = async (restaurantId, reason) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const restaurant = await Restaurant.findById(restaurantId);

    // 1. Cancel Stripe subscription
    if (restaurant.stripeSubscriptionId) {
      await stripe.subscriptions.cancel(restaurant.stripeSubscriptionId);
    }

    // 2. Export data for GDPR compliance
    const exportData = await gdprService.exportRestaurantData(restaurantId);
    await Storage.upload(`exports/${restaurantId}.json`, exportData);

    // 3. Anonymize customer data
    await Customer.updateMany(
      { 'orders.restaurant': restaurantId },
      { $set: { email: 'deleted@anonymized.local', phone: null }}
    );

    // 4. Soft delete restaurant
    await Restaurant.findByIdAndUpdate(restaurantId, {
      status: 'deleted',
      deletedAt: new Date(),
      deletionReason: reason,
    }, { session });

    // 5. Disable user account
    await User.findByIdAndUpdate(restaurant.owner, {
      status: 'disabled',
      disabledReason: 'restaurant_deleted',
    }, { session });

    await session.commitTransaction();

    // 6. Send confirmation
    await emailService.sendAccountClosureConfirmation(restaurant.owner);

  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};
```

### 6.3 Admin Tools Dashboard (8 hours)

Create superadmin tools for:
- [ ] View/search all restaurants
- [ ] Manually verify restaurants
- [ ] Impersonate restaurant owners (with audit log)
- [ ] Trigger subscription sync
- [ ] View payment failures
- [ ] Replay failed webhooks
- [ ] Export restaurant data
- [ ] Disable/enable restaurants

---

## Phase 7: Deployment & CI/CD (Week 7)
**Goal:** Push code, it deploys safely

### 7.1 Production Dockerfile (2 hours)

```dockerfile
# Build stage
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build

# Production stage
FROM node:20-alpine
WORKDIR /app

# Security: non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

COPY --from=builder --chown=nodejs:nodejs /app/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/package.json ./

USER nodejs
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=3s \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health || exit 1

CMD ["node", "dist/index.js"]
```

### 7.2 CI/CD Pipeline (4 hours)

```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - run: npm ci
      - run: npm run lint
      - run: npm run type-check
      - run: npm run test:coverage

      - name: Check coverage threshold
        run: |
          COVERAGE=$(npm run test:coverage -- --json | jq '.total.lines.pct')
          if (( $(echo "$COVERAGE < 60" | bc -l) )); then
            echo "Coverage $COVERAGE% is below 60%"
            exit 1
          fi

  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm audit --audit-level=high
      - uses: snyk/actions/node@master
        env:
          SNYK_TOKEN: ${{ secrets.SNYK_TOKEN }}

  deploy:
    needs: [test, security]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Build and push Docker image
        run: |
          docker build -t menuqr-api:${{ github.sha }} .
          docker push $REGISTRY/menuqr-api:${{ github.sha }}

      - name: Deploy to staging
        run: |
          kubectl set image deployment/menuqr-api \
            menuqr-api=$REGISTRY/menuqr-api:${{ github.sha }} \
            --namespace=staging

      - name: Run smoke tests
        run: npm run test:smoke -- --env=staging

      - name: Deploy to production
        if: success()
        run: |
          kubectl set image deployment/menuqr-api \
            menuqr-api=$REGISTRY/menuqr-api:${{ github.sha }} \
            --namespace=production
```

---

## Summary: What "Done" Looks Like

| Criterion | Before | After |
|-----------|--------|-------|
| **Secure** | IDOR, no rate limiting, hardcoded secrets | Fixed IDOR, rate limiting, secrets in vault |
| **Stable** | Race conditions, fail-open | Transactions, circuit breakers, fail-closed |
| **Tested** | 20% coverage | 60%+ coverage on critical paths |
| **Monitored** | Sentry only | Structured logs, metrics, alerts, runbooks |
| **Deployable** | Manual | CI/CD with staging, automated rollback |
| **Scales** | No indexes | Indexed, load tested to 100 concurrent |
| **Recovers** | No plan | Health checks, graceful degradation, backups |
| **Edge cases** | Breaks | Tested, handled gracefully |
| **Payments work** | Placeholder | Full Stripe integration, tested |
| **Self-service** | Manual DB edits | Automated onboarding/offboarding |

---

## Timeline Summary

| Phase | Focus | Hours | Week |
|-------|-------|-------|------|
| 0 | Stop the bleeding | 4h | Day 1-2 |
| 1 | Security foundation | 22h | Week 1 |
| 2 | Payments | 28h | Week 2 |
| 3 | Resilience | 16h | Week 3 |
| 4 | Testing | 16h | Week 4 |
| 5 | Observability | 14h | Week 5 |
| 6 | Self-service ops | 20h | Week 6 |
| 7 | CI/CD | 6h | Week 7 |
| **Total** | | **126h** | **7 weeks** |

---

## What You Can Launch After Each Phase

| After Phase | What's Launchable |
|-------------|-------------------|
| Phase 2 | **Soft launch** - Limited restaurants, you monitor closely |
| Phase 4 | **Beta launch** - Invite-only, with known limitations |
| Phase 6 | **Public launch** - Self-service signups |
| Phase 7 | **Scale** - Marketing push, handle growth |

---

## First 48 Hours Checklist

- [ ] Rotate ALL exposed credentials
- [ ] Remove hardcoded defaults from env.ts
- [ ] Add rate limiting to guest PIN endpoint
- [ ] Fix IDOR in dishController (ownership check)
- [ ] Set up Stripe test account if not done
- [ ] Run existing tests, fix any failures

**Start here. Everything else can wait until these are done.**
