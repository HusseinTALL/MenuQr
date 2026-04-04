# Système de Permissions & Délégation Temporaire — MenuQR

> **Date :** Avril 2026
> **Statut :** Conception — Non implémenté
> **Auteur :** Analyse architecturale

---

## Table des matières

1. [État actuel du système](#1-état-actuel-du-système)
2. [Acteurs manquants](#2-acteurs-manquants)
3. [Nouveaux rôles à ajouter](#3-nouveaux-rôles-à-ajouter)
4. [Changements Backend — Rôles](#4-changements-backend--rôles)
5. [Changements Frontend — Rôles](#5-changements-frontend--rôles)
6. [Délégation de Permission Temporaire](#6-délégation-de-permission-temporaire)
7. [Plan d'implémentation global](#7-plan-dimplementation-global)

---

## 1. État actuel du système

Le backend possède déjà une infrastructure solide (`permissions.ts`, `auth.ts`, `permission.ts`) avec les rôles : `owner`, `admin`, `manager`, `kitchen`, `cashier`, `staff`. Le problème est que :

- **Le frontend ignore complètement les rôles** — tous les utilisateurs connectés voient le même sidebar avec les mêmes liens
- **Aucun garde de route** côté frontend basé sur les permissions
- **Aucun composant UI conditionnel** selon le rôle
- Des rôles métier réels manquent (comptable, serveur, hôte de salle, etc.)

### Rôles existants

| Rôle | Niveau | Description |
|------|--------|-------------|
| `superadmin` | Plateforme | Accès total à tous les restaurants |
| `owner` | Restaurant | Propriétaire — accès complet + facturation |
| `admin` | Restaurant | Administrateur — large accès sauf facturation |
| `manager` | Restaurant | CRUD opérations, lecture staff |
| `kitchen` | Restaurant | KDS + lecture commandes |
| `cashier` | Restaurant | Commandes + paiements |
| `staff` | Restaurant | Accès minimal |
| `hotel_owner` / `hotel_manager` / `reception` / `room_service` / `hotel_kitchen` / `concierge` | Hôtel | Hiérarchie hôtelière |
| `delivery_driver` | Livraison | Accès autonome livraisons |

---

## 2. Acteurs manquants

| Acteur | Rôle actuel le plus proche | Problème |
|--------|---------------------------|----------|
| **Comptable** | — | N'existe pas. Besoin accès finances uniquement (facturation, rapports, exports) |
| **Serveur / Waiter** | `staff` | Trop restrictif. Besoin : prendre commande table, voir KDS, pas de gestion menu |
| **Hôte de salle** | `staff` | Besoin : gérer réservations, tables, accueil clients |
| **Responsable marketing** | `manager` | Trop large. Besoin : campagnes SMS, fidélité, avis — pas les commandes |
| **Caissier** | `cashier` | Existe mais sans écran dédié frontend |
| **Gérant de nuit** | `manager` | Comme manager mais horaires restreints (futur) |

---

## 3. Nouveaux rôles à ajouter

### Matrice de permissions

```
accountant:
  ✓ dashboard:read, dashboard:stats
  ✓ orders:read, orders:stats
  ✓ billing:read, billing:manage
  ✓ delivery:stats
  ✓ data:export

waiter:
  ✓ dashboard:read
  ✓ dishes:read, categories:read
  ✓ orders:read, orders:create, orders:update_status
  ✓ tables:read, tables:update
  ✓ kds:access

host:
  ✓ dashboard:read
  ✓ tables:read, tables:update
  ✓ reservations:read, reservations:create
  ✓ reservations:update, reservations:update_status

marketing:
  ✓ dashboard:read, dashboard:stats
  ✓ campaigns:read/create/update/delete/send
  ✓ loyalty:read, loyalty:manage
  ✓ reviews:read, reviews:moderate
```

### Ce que voit chaque rôle dans le sidebar

| Section | owner | admin | manager | accountant | waiter | host | marketing | kitchen | cashier |
|---------|:-----:|:-----:|:-------:|:----------:|:------:|:----:|:---------:|:-------:|:-------:|
| Dashboard | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ |
| Commandes | ✓ | ✓ | ✓ | ✓ (lecture) | ✓ | — | — | ✓ (lecture) | ✓ |
| KDS Cuisine | ✓ | ✓ | ✓ | — | ✓ | — | — | ✓ | — |
| Réservations | ✓ | ✓ | ✓ | — | — | ✓ | — | — | — |
| Tables | ✓ | ✓ | ✓ | — | ✓ | ✓ | — | — | — |
| Menu / Plats | ✓ | ✓ | ✓ | — | ✓ (lecture) | — | — | — | — |
| Catégories | ✓ | ✓ | ✓ | — | — | — | — | — | — |
| Campagnes SMS | ✓ | ✓ | — | — | — | — | ✓ | — | — |
| Fidélité | ✓ | ✓ | — | — | — | — | ✓ | — | — |
| Avis clients | ✓ | ✓ | ✓ | — | — | — | ✓ | — | — |
| Personnel | ✓ | ✓ | ✓ (lecture) | — | — | — | — | — | — |
| Livreurs | ✓ | ✓ | — | — | — | — | — | — | — |
| Livraisons | ✓ | ✓ | ✓ | — | — | — | — | — | — |
| Facturation | ✓ | — | — | ✓ | — | — | — | — | — |
| Paramètres | ✓ | ✓ | — | — | — | — | — | — | — |

---

## 4. Changements Backend — Rôles

### 4.1 `menuqr-api/src/models/User.ts`

Ajouter les 4 nouveaux rôles dans l'enum :

```typescript
export const USER_ROLES = [
  'owner', 'admin', 'manager', 'kitchen', 'cashier', 'staff',
  'accountant', 'waiter', 'host', 'marketing',  // ← nouveaux
  'hotel_owner', 'hotel_manager', 'reception',
  'room_service', 'hotel_kitchen', 'concierge',
  'delivery_driver', 'superadmin',
] as const;
```

### 4.2 `menuqr-api/src/config/permissions.ts`

Ajouter dans `ROLE_PERMISSIONS` :

```typescript
accountant: [
  PERMISSIONS.DASHBOARD.READ,
  PERMISSIONS.DASHBOARD.STATS,
  PERMISSIONS.ORDERS.READ,
  PERMISSIONS.ORDERS.STATS,
  PERMISSIONS.BILLING.READ,
  PERMISSIONS.BILLING.MANAGE,
  PERMISSIONS.DELIVERY.STATS,
  'data:export',
],

waiter: [
  PERMISSIONS.DASHBOARD.READ,
  PERMISSIONS.DISHES.READ,
  PERMISSIONS.CATEGORIES.READ,
  PERMISSIONS.ORDERS.READ,
  PERMISSIONS.ORDERS.CREATE,
  PERMISSIONS.ORDERS.UPDATE_STATUS,
  PERMISSIONS.TABLES.READ,
  PERMISSIONS.TABLES.UPDATE,
  PERMISSIONS.KDS.ACCESS,
],

host: [
  PERMISSIONS.DASHBOARD.READ,
  PERMISSIONS.TABLES.READ,
  PERMISSIONS.TABLES.UPDATE,
  PERMISSIONS.RESERVATIONS.READ,
  PERMISSIONS.RESERVATIONS.CREATE,
  PERMISSIONS.RESERVATIONS.UPDATE,
  PERMISSIONS.RESERVATIONS.UPDATE_STATUS,
],

marketing: [
  PERMISSIONS.DASHBOARD.READ,
  PERMISSIONS.DASHBOARD.STATS,
  PERMISSIONS.CAMPAIGNS.READ,
  PERMISSIONS.CAMPAIGNS.CREATE,
  PERMISSIONS.CAMPAIGNS.UPDATE,
  PERMISSIONS.CAMPAIGNS.DELETE,
  PERMISSIONS.CAMPAIGNS.SEND,
  PERMISSIONS.LOYALTY.READ,
  PERMISSIONS.LOYALTY.MANAGE,
  PERMISSIONS.REVIEWS.READ,
  PERMISSIONS.REVIEWS.MODERATE,
],
```

### 4.3 Middleware — aucun changement nécessaire

Le système `hasPermission()` est générique — il lira automatiquement les nouvelles permissions.

---

## 5. Changements Frontend — Rôles

### 5.1 Store `adminAuth.ts` — exposer les permissions

```typescript
const userPermissions = computed(() => {
  const role = user.value?.role;
  if (!role) return [];
  return ROLE_PERMISSIONS[role] ?? [];
});

const hasPermission = (permission: string) => {
  return userPermissions.value.includes(permission);
};

const hasAnyPermission = (permissions: string[]) => {
  return permissions.some(p => userPermissions.value.includes(p));
};
```

### 5.2 Composable `usePermissions.ts` — à créer

```typescript
// src/composables/usePermissions.ts
import { useAdminAuthStore } from '@/stores/adminAuth';
import { ROLE_PERMISSIONS } from '@/config/permissions';

export function usePermissions() {
  const authStore = useAdminAuthStore();

  const can = (permission: string) => {
    const role = authStore.user?.role;
    if (!role) return false;
    if (role === 'owner' || role === 'admin') return true;
    return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
  };

  const canAny = (...permissions: string[]) =>
    permissions.some(p => can(p));

  return { can, canAny };
}
```

### 5.3 Sidebar `AdminLayout.vue` — filtrage par rôle

Ajouter un champ `permission` sur chaque item :

```typescript
const menuGroups = computed(() => {
  const { can } = usePermissions();

  const allGroups = [
    {
      label: 'OPÉRATIONS',
      items: [
        { key: '/admin',              label: 'Dashboard',      permission: null },
        { key: '/admin/orders',       label: 'Commandes',      permission: 'orders:read' },
        { key: '/admin/kds',          label: 'Cuisine (KDS)',  permission: 'kds:access' },
        { key: '/admin/reservations', label: 'Réservations',   permission: 'reservations:read' },
        { key: '/admin/tables',       label: 'Tables',         permission: 'tables:read' },
        { key: '/admin/deliveries',   label: 'Livraisons',     permission: 'delivery:read' },
      ],
    },
    {
      label: 'CATALOGUE',
      items: [
        { key: '/admin/dishes',      label: 'Menu',        permission: 'dishes:read' },
        { key: '/admin/categories',  label: 'Catégories',  permission: 'categories:read' },
      ],
    },
    {
      label: 'MARKETING',
      items: [
        { key: '/admin/campaigns',  label: 'Campagnes SMS',  permission: 'campaigns:read' },
        { key: '/admin/loyalty',    label: 'Fidélité',       permission: 'loyalty:read' },
        { key: '/admin/reviews',    label: 'Avis Clients',   permission: 'reviews:read' },
      ],
    },
    {
      label: 'FINANCES',
      items: [
        { key: '/admin/billing',  label: 'Abonnement & Facturation',  permission: 'billing:read' },
      ],
    },
    {
      label: 'GESTION',
      items: [
        { key: '/admin/staff',    label: 'Personnel',  permission: 'staff:read' },
        { key: '/admin/drivers',  label: 'Livreurs',   permission: 'drivers:read' },
      ],
    },
    {
      label: 'CONFIGURATION',
      items: [
        { key: '/admin/settings',  label: 'Paramètres',  permission: 'restaurant:settings' },
      ],
    },
  ];

  // Filtrer selon les permissions de l'utilisateur connecté
  return allGroups
    .map(group => ({
      ...group,
      items: group.items.filter(item => !item.permission || can(item.permission)),
    }))
    .filter(group => group.items.length > 0);
});
```

### 5.4 Gardes de route `router/index.ts`

Ajouter `permission` dans les méta des routes :

```typescript
{ path: 'billing',    meta: { permission: 'billing:read' } },
{ path: 'campaigns',  meta: { permission: 'campaigns:read' } },
{ path: 'loyalty',    meta: { permission: 'loyalty:read' } },
{ path: 'staff',      meta: { permission: 'staff:read' } },
{ path: 'settings',   meta: { permission: 'restaurant:settings' } },
// etc.
```

Puis dans `beforeEach` :

```typescript
if (to.meta.permission) {
  const authStore = useAdminAuthStore();
  const role = authStore.user?.role;
  const userPerms = ROLE_PERMISSIONS[role] ?? [];

  if (!userPerms.includes(to.meta.permission as string)) {
    next({ path: '/admin', query: { forbidden: '1' } });
    return;
  }
}
```

### 5.5 Directive `v-permission` — pour les boutons/actions

```typescript
// src/directives/permission.ts
export const vPermission = {
  mounted(el: HTMLElement, binding: DirectiveBinding) {
    const authStore = useAdminAuthStore();
    const required = binding.value as string;
    const role = authStore.user?.role;
    const perms = ROLE_PERMISSIONS[role] ?? [];

    if (!perms.includes(required)) {
      el.style.display = 'none';
    }
  }
};

// Utilisation dans les vues :
// <a-button v-permission="'dishes:delete'">Supprimer</a-button>
// <a-button v-permission="'staff:create'">Ajouter personnel</a-button>
```

---

## 6. Délégation de Permission Temporaire

### Concept

Un admin/manager peut accorder temporairement une permission sensible à un subordonné pour **une action précise sur une ressource précise**. Le token est à usage unique et expire automatiquement.

```
Staff              Admin/Manager         Système
  │                     │                   │
  │─── demande ────────►│                   │
  │    "supprimer        │                   │
  │     commande #42"    │                   │
  │                      │──approve──────────►│ crée DelegationToken
  │◄─── token ──────────│                   │ (1 usage, 5 min)
  │                      │                   │
  │─── action + token ──────────────────────►│ valide token
  │                      │                   │ exécute action
  │                      │                   │ invalide token
  │                      │◄── confirmation ──│ audit log
```

### 6.1 Modèle `DelegationToken`

**Nouveau fichier :** `menuqr-api/src/models/DelegationToken.ts`

```typescript
import mongoose, { Document, Schema } from 'mongoose';
import crypto from 'crypto';

export interface IDelegationToken extends Document {
  token: string;

  // Qui a demandé et qui a accordé
  requestedBy: mongoose.Types.ObjectId;
  requestedByName: string;
  grantedBy?: mongoose.Types.ObjectId;
  grantedByName?: string;
  restaurantId: mongoose.Types.ObjectId;

  // Ce qui est autorisé
  permission: string;       // ex: 'orders:delete'
  resourceType: string;     // ex: 'Order'
  resourceId: string;       // ex: '683abc...'
  resourceLabel?: string;   // ex: 'Commande #42'

  // Justifications
  staffReason: string;
  adminNote?: string;

  // Contrôle d'usage
  expiresAt: Date;          // now + 5 minutes par défaut
  usedAt?: Date;
  usageLimit: number;       // 1 par défaut
  usedCount: number;

  // Cycle de vie
  status: 'pending' | 'approved' | 'rejected' | 'used' | 'expired';
  rejectionReason?: string;
}

const DelegationTokenSchema = new Schema<IDelegationToken>({
  token: {
    type: String,
    unique: true,
    default: () => crypto.randomBytes(32).toString('hex'),
  },
  requestedBy:     { type: Schema.Types.ObjectId, ref: 'User', required: true },
  requestedByName: { type: String, required: true },
  grantedBy:       { type: Schema.Types.ObjectId, ref: 'User' },
  grantedByName:   { type: String },
  restaurantId:    { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
  permission:      { type: String, required: true },
  resourceType:    { type: String, required: true },
  resourceId:      { type: String, required: true },
  resourceLabel:   { type: String },
  staffReason:     { type: String, required: true },
  adminNote:       { type: String },
  expiresAt:       { type: Date, required: true },
  usedAt:          { type: Date },
  usageLimit:      { type: Number, default: 1 },
  usedCount:       { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'used', 'expired'],
    default: 'pending',
  },
  rejectionReason: { type: String },
}, { timestamps: true });

// Auto-suppression MongoDB après 1 heure
DelegationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });
DelegationTokenSchema.index({ restaurantId: 1, status: 1 });
DelegationTokenSchema.index({ requestedBy: 1, status: 1 });

export const DelegationToken = mongoose.model<IDelegationToken>(
  'DelegationToken', DelegationTokenSchema
);
```

### 6.2 API Endpoints

**Nouveau fichier :** `menuqr-api/src/controllers/delegationController.ts`

#### Staff — Demander une permission

```typescript
// POST /api/admin/delegation/request
export const requestDelegation = async (req, res) => {
  const { permission, resourceType, resourceId, resourceLabel, staffReason } = req.body;
  const staff = req.user;

  // Vérifier que le staff n'a effectivement pas la permission
  if (userHasPermission(staff, permission)) {
    return res.status(400).json({
      success: false,
      message: 'Vous avez déjà cette permission'
    });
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
    expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 min pour approuver
    status: 'pending',
  });

  // Notifier les admins/managers via socket
  socketService.notifyAdmins(staff.restaurantId, 'delegation:request', {
    delegationId: delegation._id,
    requestedBy: staff.name,
    permission,
    resourceLabel,
    staffReason,
  });

  res.json({ success: true, data: { delegationId: delegation._id } });
};
```

#### Admin — Approuver

```typescript
// POST /api/admin/delegation/:id/approve
export const approveDelegation = async (req, res) => {
  const admin = req.user;
  const { adminNote } = req.body;
  const delegation = await DelegationToken.findById(req.params.id);

  if (!delegation || delegation.status !== 'pending') {
    return res.status(404).json({ success: false, message: 'Demande introuvable' });
  }

  // Un admin ne peut pas déléguer une permission qu'il n'a pas lui-même
  if (!userHasPermission(admin, delegation.permission)) {
    return res.status(403).json({
      success: false,
      message: 'Vous ne pouvez pas déléguer une permission que vous n\'avez pas'
    });
  }

  await delegation.updateOne({
    status: 'approved',
    grantedBy: admin._id,
    grantedByName: admin.name,
    adminNote,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5 min pour exécuter
  });

  // Notifier le staff avec le token
  socketService.notifyUser(delegation.requestedBy, 'delegation:approved', {
    delegationId: delegation._id,
    token: delegation.token,
    permission: delegation.permission,
    resourceLabel: delegation.resourceLabel,
    expiresAt: delegation.expiresAt,
    adminNote,
  });

  await AuditLog.log({
    action: 'permission_change',
    category: 'staff',
    userId: admin._id,
    description: `Délégation accordée à ${delegation.requestedByName} : ${delegation.permission} sur ${delegation.resourceLabel}`,
  });

  res.json({ success: true });
};
```

#### Admin — Rejeter

```typescript
// POST /api/admin/delegation/:id/reject
export const rejectDelegation = async (req, res) => {
  const { rejectionReason } = req.body;
  const delegation = await DelegationToken.findById(req.params.id);

  await delegation.updateOne({ status: 'rejected', rejectionReason });

  socketService.notifyUser(delegation.requestedBy, 'delegation:rejected', {
    delegationId: delegation._id,
    rejectionReason,
  });

  res.json({ success: true });
};
```

#### Admin — Voir les demandes en attente

```typescript
// GET /api/admin/delegation/pending
export const getPendingDelegations = async (req, res) => {
  const delegations = await DelegationToken.find({
    restaurantId: req.user.restaurantId,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  res.json({ success: true, data: delegations });
};
```

### 6.3 Middleware — Validation du token de délégation

**Nouveau fichier :** `menuqr-api/src/middleware/delegation.ts`

```typescript
export const requireDelegationOrPermission = (permission: string) => {
  return async (req, res, next) => {
    const user = req.user;

    // Cas 1 : l'utilisateur a la permission normalement
    if (userHasPermission(user, permission)) {
      return next();
    }

    // Cas 2 : délégation temporaire via header
    const delegationToken = req.headers['x-delegation-token'] as string;

    if (!delegationToken) {
      return res.status(403).json({
        success: false,
        code: 'PERMISSION_DENIED',
        requiresDelegation: true,   // ← signal au frontend
        permission,
        message: 'Permission insuffisante. Demandez une autorisation à votre responsable.'
      });
    }

    // Valider le token de manière atomique
    const delegation = await DelegationToken.findOne({
      token: delegationToken,
      status: 'approved',
      permission,
      requestedBy: user._id,
      expiresAt: { $gt: new Date() },
      $expr: { $lt: ['$usedCount', '$usageLimit'] },
    });

    if (!delegation) {
      return res.status(403).json({
        success: false,
        code: 'INVALID_DELEGATION_TOKEN',
        message: 'Token de délégation invalide, expiré ou déjà utilisé.'
      });
    }

    // Vérifier que le token cible bien la bonne ressource
    const resourceId = req.params.id || req.params.orderId;
    if (delegation.resourceId !== resourceId) {
      return res.status(403).json({
        success: false,
        code: 'DELEGATION_RESOURCE_MISMATCH',
        message: 'Ce token ne concerne pas cette ressource.'
      });
    }

    // Consommer le token atomiquement (évite les race conditions)
    await DelegationToken.updateOne(
      { _id: delegation._id },
      {
        $inc: { usedCount: 1 },
        $set: {
          usedAt: new Date(),
          status: delegation.usedCount + 1 >= delegation.usageLimit ? 'used' : 'approved',
        }
      }
    );

    // Attacher au contexte pour l'audit post-action
    req.delegation = delegation;
    next();
  };
};
```

#### Utilisation dans les routes sensibles

```typescript
// Avant (permission directe) :
router.delete('/orders/:id',
  authenticate,
  hasPermission('orders:delete'),
  deleteOrder
);

// Après (permission OU délégation) :
router.delete('/orders/:id',
  authenticate,
  requireDelegationOrPermission('orders:delete'),
  deleteOrder
);
```

### 6.4 Audit automatique post-action

```typescript
// Dans deleteOrder (et tout controller recevant une délégation)
export const deleteOrder = async (req, res) => {
  // ... logique suppression ...

  await AuditLog.log({
    action: 'delete',
    category: 'order',
    userId: req.user._id,
    targetId: order._id,
    targetName: `Commande #${order.orderNumber}`,
    description: req.delegation
      ? `Suppression par délégation accordée par ${req.delegation.grantedByName}`
      : 'Suppression directe',
    metadata: req.delegation
      ? { delegationId: req.delegation._id, grantedBy: req.delegation.grantedByName }
      : undefined,
  });

  // Confirmer à l'admin que l'action a été effectuée
  if (req.delegation) {
    socketService.notifyUser(req.delegation.grantedBy, 'delegation:used', {
      action: 'Suppression commande',
      resourceLabel: `Commande #${order.orderNumber}`,
      executedBy: req.user.name,
    });
  }
};
```

### 6.5 Frontend — Composable `useDelegation.ts`

```typescript
// src/composables/useDelegation.ts
export function useDelegation() {
  const socket = useSocket();
  const pendingDelegation = ref<{ id: string; token: string | null } | null>(null);
  const delegationStatus = ref<'idle' | 'pending' | 'approved' | 'rejected'>('idle');

  const requestAuthorization = async (params: {
    permission: string;
    resourceType: string;
    resourceId: string;
    resourceLabel: string;
    staffReason: string;
  }) => {
    delegationStatus.value = 'pending';
    const res = await api.post('/admin/delegation/request', params);
    pendingDelegation.value = { id: res.data.delegationId, token: null };

    return new Promise<string>((resolve, reject) => {
      socket.once('delegation:approved', (data) => {
        if (data.delegationId === pendingDelegation.value?.id) {
          pendingDelegation.value!.token = data.token;
          delegationStatus.value = 'approved';
          resolve(data.token);
        }
      });
      socket.once('delegation:rejected', (data) => {
        if (data.delegationId === pendingDelegation.value?.id) {
          delegationStatus.value = 'rejected';
          reject(new Error(data.rejectionReason || 'Demande refusée'));
        }
      });
    });
  };

  const executeWithDelegation = async (token: string, action: () => Promise<any>) => {
    api.setDelegationToken(token);
    try {
      return await action();
    } finally {
      api.clearDelegationToken();
      pendingDelegation.value = null;
      delegationStatus.value = 'idle';
    }
  };

  return { requestAuthorization, executeWithDelegation, delegationStatus };
}
```

### 6.6 Frontend — Gestion dans une vue (ex: OrdersView.vue)

```typescript
const { requestAuthorization, executeWithDelegation, delegationStatus } = useDelegation();

const handleDeleteOrder = async (order) => {
  try {
    await api.deleteOrder(order._id);
    message.success('Commande supprimée');
  } catch (err) {
    if (err.response?.data?.requiresDelegation) {
      await askDelegation(order);
    }
  }
};

const askDelegation = async (order) => {
  const staffReason = await modal.prompt('Raison de la suppression ?');
  if (!staffReason) return;

  message.loading('En attente d\'autorisation du responsable...', 0);

  try {
    const token = await requestAuthorization({
      permission: 'orders:delete',
      resourceType: 'Order',
      resourceId: order._id,
      resourceLabel: `Commande #${order.orderNumber}`,
      staffReason,
    });

    message.destroy();
    await executeWithDelegation(token, () => api.deleteOrder(order._id));
    message.success('Commande supprimée avec autorisation');

  } catch (err) {
    message.destroy();
    message.error(`Refusé : ${err.message}`);
  }
};
```

### 6.7 Frontend — Panel d'approbation (composant admin)

```vue
<template>
  <!-- Bouton flottant visible uniquement par owner/admin/manager -->
  <a-badge :count="pendingRequests.length" v-if="can('staff:manage')">
    <a-button @click="drawerVisible = true">
      <KeyOutlined /> Autorisations en attente
    </a-button>
  </a-badge>

  <a-drawer title="Demandes d'autorisation" v-model:open="drawerVisible" :width="400">
    <div v-if="pendingRequests.length === 0" class="empty">
      Aucune demande en attente
    </div>

    <div v-for="req in pendingRequests" :key="req.id" class="delegation-card">
      <div class="requester">
        <a-avatar>{{ req.requestedByName[0] }}</a-avatar>
        <strong>{{ req.requestedByName }}</strong>
      </div>

      <a-tag color="orange">{{ req.permission }}</a-tag>
      <p>Ressource : <strong>{{ req.resourceLabel }}</strong></p>
      <p>Raison : <em>{{ req.staffReason }}</em></p>
      <p class="expires">Expire dans : <a-countdown :value="req.expiresAt" /></p>

      <a-input
        v-model:value="adminNotes[req.id]"
        placeholder="Note pour le staff (optionnelle)"
        class="mb-2"
      />
      <div class="actions">
        <a-button type="primary" @click="approve(req)">Autoriser</a-button>
        <a-button danger @click="reject(req)">Refuser</a-button>
      </div>
    </div>
  </a-drawer>
</template>
```

### 6.8 Événements Socket à ajouter

| Événement | Émetteur | Destinataire | Données |
|-----------|----------|--------------|---------|
| `delegation:request` | Staff → API → Socket | Admins du restaurant | id, permission, resourceLabel, staffReason |
| `delegation:approved` | Admin → API → Socket | Staff concerné | id, token, expiresAt, adminNote |
| `delegation:rejected` | Admin → API → Socket | Staff concerné | id, rejectionReason |
| `delegation:used` | API (post-action) | Admin qui a accordé | action, resourceLabel, executedBy |

---

## 7. Plan d'implémentation global

### Phase 1 — Nouveaux rôles Backend *(1-2 jours)*

- [ ] Ajouter `accountant`, `waiter`, `host`, `marketing` dans `User.ts`
- [ ] Ajouter leurs permissions dans `ROLE_PERMISSIONS` dans `permissions.ts`
- [ ] Tester que les accès API sont correctement refusés/accordés

### Phase 2 — Frontend Permissions *(1 jour)*

- [ ] Exposer `hasPermission()` dans `adminAuth` store
- [ ] Créer `src/composables/usePermissions.ts`
- [ ] Partager `ROLE_PERMISSIONS` entre frontend et backend (package `shared` ou duplication contrôlée)

### Phase 3 — Sidebar & Navigation *(1 jour)*

- [ ] Ajouter `permission: '...'` sur chaque item de `menuGroups` dans `AdminLayout.vue`
- [ ] Filtrer les items dans le `computed` menuGroups
- [ ] Ajouter le garde `to.meta.permission` dans `router/index.ts`

### Phase 4 — Boutons & Actions *(1-2 jours)*

- [ ] Créer la directive `v-permission`
- [ ] L'appliquer sur les boutons Créer/Modifier/Supprimer dans chaque vue admin

### Phase 5 — Délégation Backend *(1-2 jours)*

- [ ] Créer le modèle `DelegationToken`
- [ ] Créer `delegationController.ts` (4 endpoints)
- [ ] Créer le middleware `requireDelegationOrPermission`
- [ ] Ajouter les routes dans `restaurantRoutes.ts`
- [ ] Ajouter les événements socket `delegation:*`

### Phase 6 — Délégation Frontend *(1-2 jours)*

- [ ] Créer `src/composables/useDelegation.ts`
- [ ] Créer le composant `DelegationApprovalPanel.vue` (panel admin)
- [ ] Intégrer le flow dans les vues sensibles (OrdersView, etc.)

### Phase 7 — Gestion du Personnel *(0.5 jour)*

- [ ] Dans `StaffView.vue`, ajouter les nouveaux rôles dans le sélecteur
- [ ] Afficher clairement le rôle de chaque membre avec ses accès

---

## Résumé des efforts

| Phase | Composant | Durée estimée |
|-------|-----------|---------------|
| 1-2 | Rôles backend + store frontend | 2-3 jours |
| 3-4 | Sidebar + directives | 2-3 jours |
| 5-6 | Délégation complète | 3-4 jours |
| 7 | UI Gestion staff | 0.5 jour |
| **Total** | | **~8-10 jours** |

> **Priorité recommandée :** Phases 1→3 en premier (impact immédiat sur la sécurité et l'UX), puis Phases 5→6 (délégation) en second sprint.
