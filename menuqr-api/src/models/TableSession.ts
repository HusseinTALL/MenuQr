import mongoose, { Document, Schema } from 'mongoose';

// Session statuses
export type TableSessionStatus = 'active' | 'ordering' | 'locked' | 'submitted' | 'closed';

// Participant interface
export interface IParticipant {
  participantId: string;
  customerId?: mongoose.Types.ObjectId;
  displayName: string;
  color: string;
  isHost: boolean;
  isConnected: boolean;
  isReady: boolean;
  joinedAt: Date;
  lastActiveAt: Date;
}

// Selected option choice in cart item
export interface ICartOptionChoice {
  id: string;
  name: string;
  priceModifier: number;
}

// Selected option in cart item
export interface ICartSelectedOption {
  optionId: string;
  optionName: string;
  choiceIds: string[];
  choices: ICartOptionChoice[];
  priceModifier: number;
}

// Shared cart item
export interface ISharedCartItem {
  itemId: string;
  participantId: string;
  dishId: mongoose.Types.ObjectId;
  dishName: string;
  dishImage?: string;
  quantity: number;
  selectedOptions: ICartSelectedOption[];
  notes?: string;
  unitPrice: number;
  totalPrice: number;
  addedAt: Date;
  updatedAt: Date;
}

// Main TableSession interface
export interface ITableSession extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableNumber: string;
  tableId?: mongoose.Types.ObjectId;
  sessionCode: string;
  status: TableSessionStatus;
  participants: IParticipant[];
  hostParticipantId: string;
  sharedCart: ISharedCartItem[];
  cartSubtotal: number;
  orderNotes: string;
  createdAt: Date;
  updatedAt: Date;
  lastActivityAt: Date;
  expiresAt: Date;
  orderId?: mongoose.Types.ObjectId;
  submittedAt?: Date;
}

// Participant schema
const participantSchema = new Schema<IParticipant>(
  {
    participantId: {
      type: String,
      required: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
    },
    displayName: {
      type: String,
      required: true,
      maxlength: [50, 'Le nom ne peut pas dépasser 50 caractères'],
    },
    color: {
      type: String,
      required: true,
      match: [/^#[0-9A-Fa-f]{6}$/, 'Couleur invalide'],
    },
    isHost: {
      type: Boolean,
      default: false,
    },
    isConnected: {
      type: Boolean,
      default: true,
    },
    isReady: {
      type: Boolean,
      default: false,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

// Cart option choice schema
const cartOptionChoiceSchema = new Schema<ICartOptionChoice>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    priceModifier: { type: Number, default: 0 },
  },
  { _id: false }
);

// Cart selected option schema
const cartSelectedOptionSchema = new Schema<ICartSelectedOption>(
  {
    optionId: { type: String, required: true },
    optionName: { type: String, required: true },
    choiceIds: [{ type: String }],
    choices: [cartOptionChoiceSchema],
    priceModifier: { type: Number, default: 0 },
  },
  { _id: false }
);

// Shared cart item schema
const sharedCartItemSchema = new Schema<ISharedCartItem>(
  {
    itemId: {
      type: String,
      required: true,
    },
    participantId: {
      type: String,
      required: true,
    },
    dishId: {
      type: Schema.Types.ObjectId,
      ref: 'Dish',
      required: true,
    },
    dishName: {
      type: String,
      required: true,
    },
    dishImage: {
      type: String,
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'La quantité doit être au moins 1'],
    },
    selectedOptions: [cartSelectedOptionSchema],
    notes: {
      type: String,
      maxlength: [200, 'Les notes ne peuvent pas dépasser 200 caractères'],
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    addedAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

// Main TableSession schema
const tableSessionSchema = new Schema<ITableSession>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: [true, 'Le restaurant est requis'],
      index: true,
    },
    tableNumber: {
      type: String,
      required: [true, 'Le numéro de table est requis'],
      trim: true,
    },
    tableId: {
      type: Schema.Types.ObjectId,
      ref: 'Table',
    },
    sessionCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      match: [/^[A-Z0-9]{4}$/, 'Code de session invalide'],
    },
    status: {
      type: String,
      enum: {
        values: ['active', 'ordering', 'locked', 'submitted', 'closed'],
        message: 'Statut invalide: {VALUE}',
      },
      default: 'active',
    },
    participants: {
      type: [participantSchema],
      default: [],
      validate: {
        validator: function (participants: IParticipant[]) {
          return participants.length <= 20;
        },
        message: 'Maximum 20 participants par session',
      },
    },
    hostParticipantId: {
      type: String,
      required: true,
    },
    sharedCart: {
      type: [sharedCartItemSchema],
      default: [],
    },
    cartSubtotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    orderNotes: {
      type: String,
      default: '',
      maxlength: [500, 'Les notes ne peuvent pas dépasser 500 caractères'],
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 3 * 60 * 60 * 1000), // 3 hours
    },
    orderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
    },
    submittedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
// Unique active session per table (only one active/ordering/locked session per table)
tableSessionSchema.index(
  { restaurantId: 1, tableNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['active', 'ordering', 'locked'] },
    },
  }
);

// Session code lookup (unique)
tableSessionSchema.index({ sessionCode: 1 }, { unique: true });

// TTL index for automatic cleanup
tableSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Restaurant + status for admin queries
tableSessionSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });

// Participant lookup
tableSessionSchema.index({ 'participants.participantId': 1 });

// Pre-save hook to update lastActivityAt
tableSessionSchema.pre('save', function () {
  if (this.isModified('sharedCart') || this.isModified('participants')) {
    this.lastActivityAt = new Date();
    // Extend expiration on activity
    this.expiresAt = new Date(Date.now() + 3 * 60 * 60 * 1000);
  }
});

// Pre-save hook to recalculate cart subtotal
tableSessionSchema.pre('save', function () {
  if (this.isModified('sharedCart')) {
    this.cartSubtotal = this.sharedCart.reduce((sum, item) => sum + item.totalPrice, 0);
  }
});

// Virtual for active participant count
tableSessionSchema.virtual('activeParticipantCount').get(function () {
  return this.participants.filter((p) => p.isConnected).length;
});

// Virtual for total item count
tableSessionSchema.virtual('totalItemCount').get(function () {
  return this.sharedCart.reduce((sum, item) => sum + item.quantity, 0);
});

// Ensure virtuals are included in JSON output
tableSessionSchema.set('toJSON', { virtuals: true });
tableSessionSchema.set('toObject', { virtuals: true });

export const TableSession = mongoose.model<ITableSession>('TableSession', tableSessionSchema);
export default TableSession;
