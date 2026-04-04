import mongoose, { Document, Schema } from 'mongoose';
import crypto from 'crypto';

export interface IDelegationToken extends Document {
  _id: mongoose.Types.ObjectId;
  token: string;

  // Who requested and who approved
  requestedBy: mongoose.Types.ObjectId;
  requestedByName: string;
  grantedBy?: mongoose.Types.ObjectId;
  grantedByName?: string;
  restaurantId: mongoose.Types.ObjectId;

  // What is authorised
  permission: string;      // e.g. 'orders:delete'
  resourceType: string;    // e.g. 'Order'
  resourceId: string;      // e.g. '683abc...'
  resourceLabel?: string;  // e.g. 'Commande #42'

  // Justifications
  staffReason: string;
  adminNote?: string;

  // Usage control
  expiresAt: Date;         // now + 10 min to approve / now + 5 min to execute
  usedAt?: Date;
  usageLimit: number;      // 1 by default
  usedCount: number;

  // Lifecycle
  status: 'pending' | 'approved' | 'rejected' | 'used' | 'expired';
  rejectionReason?: string;

  createdAt: Date;
  updatedAt: Date;
}

const DelegationTokenSchema = new Schema<IDelegationToken>(
  {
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
  },
  { timestamps: true }
);

// MongoDB auto-remove 1 hour after expiry
DelegationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });
DelegationTokenSchema.index({ restaurantId: 1, status: 1 });
DelegationTokenSchema.index({ requestedBy: 1, status: 1 });

export const DelegationToken = mongoose.model<IDelegationToken>(
  'DelegationToken',
  DelegationTokenSchema
);
