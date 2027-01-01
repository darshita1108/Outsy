import mongoose, { Schema, type InferSchemaType } from 'mongoose';

// 1. Auth User & Sessions
const userSchema = new Schema(
  {
    email: { type: String, trim: true, lowercase: true, sparse: true, unique: true },
    phone: { type: String, trim: true, sparse: true, unique: true },
    passwordHash: { type: String, select: false },
    googleId: { type: String, sparse: true, unique: true },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    roles: { type: [String], default: ['user'] },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended', 'deleted'],
      default: 'active',
      index: true,
    },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    refreshTokenHash: { type: String, required: true },
    userAgent: { type: String, default: null },
    ipAddress: { type: String, default: null },
    revokedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true }
);

const otpTokenSchema = new Schema(
  {
    identifier: { type: String, required: true, index: true }, // email or E.164 phone
    purpose: {
      type: String,
      enum: ['phone_otp', 'magic_link', 'password_reset'],
      required: true,
    },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    usedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true }
);

// 2. Shared User Profile (Private fields stripped by public serializer)
const profileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    fullName: { type: String, required: true, trim: true, maxlength: 80 },
    dateOfBirth: { type: Date, default: null }, // Private: never returned publicly
    age: { type: Number, min: 18, max: 120, default: null },
    gender: { type: String, default: 'prefer_not_to_say' },
    city: { type: String, default: 'Pune', index: true },
    locality: { type: String, default: null },
    approxLat: { type: Number, default: null },
    approxLng: { type: Number, default: null },
    bio: { type: String, default: '', maxlength: 500 },
    avatarUrl: { type: String, default: null },
    photos: { type: [String], default: [] },
    interests: { type: [String], default: [] },
    languages: { type: [String], default: ['English'] },
    occupation: { type: String, default: null },
    prompts: {
      type: [{ question: String, answer: String }],
      default: [],
    },
    verified: { type: Boolean, default: false },
    onboardingCompleted: { type: Boolean, default: false },
    // Reliability & Ratings
    reliabilityRating: { type: Number, min: 1, max: 5, default: 5 },
    ratingCount: { type: Number, min: 0, default: 0 },
    lastMinuteCancelCount: { type: Number, min: 0, default: 0 },
    completedPlansCount: { type: Number, min: 0, default: 0 },
    // Privacy controls
    showAge: { type: Boolean, default: true },
    showCity: { type: Boolean, default: true },
    showInterests: { type: Boolean, default: true },
    showActivity: { type: Boolean, default: true },
    showLifestyle: { type: Boolean, default: true },
    allowDirectMessages: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// 3. Date Mode Preferences (Strictly isolated from Social mode, 18+ enforced)
const dateProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    dateModeStatus: {
      type: String,
      enum: ['not_started', 'active', 'paused'],
      default: 'not_started',
      index: true,
    },
    datingIntentions: { type: [String], default: [] },
    openToIntentions: { type: [String], default: [] },
    interestedIn: { type: [String], default: ['everyone'] },
    preferredMinAge: { type: Number, min: 18, max: 99, default: 21 },
    preferredMaxAge: { type: Number, min: 18, max: 99, default: 35 },
    preferredDistanceKm: { type: Number, min: 1, max: 200, default: 25 },
    preferredActivities: { type: [String], default: [] },
    idealFirstDate: { type: String, default: '' },
    prompts: {
      type: [{ question: String, answer: String }],
      default: [],
    },
    discloseIntention: { type: Boolean, default: true },
    dateOnboardingCompleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// 4. Unified Plan Entity (Social & Date strictly separated by `mode`)
const planSchema = new Schema(
  {
    mode: { type: String, enum: ['social', 'date'], required: true, index: true },
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, default: '', maxlength: 2000 },
    categorySlug: { type: String, required: true, index: true },
    categoryName: { type: String, required: true },
    city: { type: String, required: true, index: true },
    area: { type: String, required: true },
    venueName: { type: String, default: null },
    privateAddress: { type: String, default: null }, // Revealed only to host & accepted participants
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, default: null },
    maxParticipants: { type: Number, min: 2, max: 100, default: 6 },
    acceptedCount: { type: Number, min: 1, default: 1 }, // Host counts as 1
    status: {
      type: String,
      enum: ['open', 'closed', 'cancelled', 'completed'],
      default: 'open',
      index: true,
    },
    budgetLabel: { type: String, default: 'Flexible' },
    estimatedBudgetMinor: { type: Number, min: 0, default: 0 },
    currency: { type: String, default: 'INR' },
    coverImageUrl: { type: String, default: null },
    galleryUrls: { type: [String], default: [] },
    // Date-specific fields
    vibe: { type: String, default: null },
    eligibleGenders: { type: [String], default: ['everyone'] },
    planMinAge: { type: Number, min: 18, max: 99, default: 18 },
    planMaxAge: { type: Number, min: 18, max: 99, default: 60 },
    intentionOverride: { type: String, default: null },
    discloseIntention: { type: Boolean, default: true },
  },
  { timestamps: true }
);
planSchema.index({ mode: 1, city: 1, status: 1, startsAt: 1 });

// 5. Plan Memberships & Skips (Social)
const planMembershipSchema = new Schema(
  {
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['host', 'guest'], default: 'guest' },
    status: {
      type: String,
      enum: ['interested', 'skipped', 'pending', 'accepted', 'declined', 'withdrawn', 'removed'],
      required: true,
    },
    message: { type: String, default: null, maxlength: 500 },
    voiceNoteUrl: { type: String, default: null },
    respondedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
planMembershipSchema.index({ planId: 1, userId: 1 }, { unique: true });
planMembershipSchema.index({ userId: 1, status: 1 });

// 6. Date Interests (1-to-1 Date Mode)
const dateInterestSchema = new Schema(
  {
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true },
    fromUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    toUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['saved', 'skipped', 'pending', 'accepted', 'declined', 'withdrawn'],
      required: true,
    },
    note: { type: String, default: null, maxlength: 500 },
    voiceNoteUrl: { type: String, default: null },
  },
  { timestamps: true }
);
dateInterestSchema.index({ planId: 1, fromUserId: 1 }, { unique: true });

// 7. Conversations & Messages (1 Plan = 1 Group Chat; 1 Pair = 1 Direct/Date Chat)
const conversationSchema = new Schema(
  {
    type: { type: String, enum: ['direct', 'plan_group', 'date_private'], required: true },
    mode: { type: String, enum: ['social', 'date'], default: 'social' },
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', default: null, index: true },
    pairKey: { type: String, sparse: true, unique: true }, // e.g. "direct:minId:maxId" or "plan_group:planId"
    participantIds: [{ type: Schema.Types.ObjectId, ref: 'User', index: true }],
    lastMessageText: { type: String, default: null },
    lastMessageAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

const messageSchema = new Schema(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['text', 'voice', 'image', 'system'], default: 'text' },
    body: { type: String, default: '', maxlength: 4000 },
    mediaUrl: { type: String, default: null },
    durationMs: { type: Number, default: null },
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);
messageSchema.index({ conversationId: 1, createdAt: 1 });

// 8. Notifications, Device Tokens & Preferences (Custom Notification Service)
const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    entityType: { type: String, default: null },
    entityId: { type: String, default: null },
    isRead: { type: Boolean, default: false, index: true },
    pushSentAt: { type: Date, default: null },
  },
  { timestamps: true }
);
notificationSchema.index({ userId: 1, createdAt: -1 });

const deviceTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    expoPushToken: { type: String, required: true, unique: true },
    platform: { type: String, enum: ['ios', 'android', 'web'], required: true },
    deviceName: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const notificationPrefSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    pushEnabled: { type: Boolean, default: true },
    directMessages: { type: Boolean, default: true },
    chatMessages: { type: Boolean, default: true },
    joinUpdates: { type: Boolean, default: true },
    planReminders: { type: Boolean, default: true },
    recommendations: { type: Boolean, default: true },
    marketing: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// 9. Safety, Polls, Expenses & Subscriptions
const userBlockSchema = new Schema(
  {
    blockerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    blockedId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
userBlockSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });

const safetyReportSchema = new Schema(
  {
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetType: { type: String, enum: ['user', 'plan', 'message'], required: true },
    targetId: { type: String, required: true },
    reason: { type: String, required: true, maxlength: 120 },
    details: { type: String, default: '', maxlength: 1000 },
    status: { type: String, enum: ['open', 'reviewed', 'resolved'], default: 'open' },
  },
  { timestamps: true }
);

const subscriptionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    tier: { type: String, enum: ['free', 'outsy_plus'], default: 'free' },
    provider: { type: String, default: null },
    productId: { type: String, default: null },
    status: { type: String, enum: ['active', 'expired', 'cancelled'], default: 'active' },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// 10. Saved Items, Events, Expenses, Friends, Trusted Contacts & Search History
const savedItemSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    itemType: { type: String, enum: ['plan', 'event', 'place', 'person'], required: true },
    itemId: { type: String, required: true },
    title: { type: String, default: null },
    subtitle: { type: String, default: null },
    imageUrl: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);
savedItemSchema.index({ userId: 1, itemType: 1, itemId: 1 }, { unique: true });

const eventSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    categoryId: { type: String, default: null },
    description: { type: String, default: '', maxlength: 2000 },
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, default: null },
    venueName: { type: String, required: true, trim: true },
    area: { type: String, default: null },
    city: { type: String, required: true, index: true },
    address: { type: String, default: null },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    imageUrl: { type: String, default: null },
    bookingUrl: { type: String, default: null },
    priceLabel: { type: String, default: null },
    status: { type: String, enum: ['upcoming', 'cancelled', 'expired'], default: 'upcoming', index: true },
  },
  { timestamps: true }
);

const expenseSchema = new Schema(
  {
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    amountMinor: { type: Number, required: true, min: 1 },
    paidBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    currency: { type: String, default: 'INR' },
    category: { type: String, default: 'other' },
    splitMethod: { type: String, enum: ['equal', 'exact', 'percentage'], default: 'equal' },
    expenseDate: { type: String, required: true },
    notes: { type: String, default: null, maxlength: 500 },
    splits: {
      type: [{ user_id: String, amount_minor: Number, percentage: Number }],
      default: [],
    },
    receipts: {
      type: [{ storage_path: String, mime_type: String, size_bytes: Number, uploaded_by: String, created_at: Date }],
      default: [],
    },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

const settlementSchema = new Schema(
  {
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true, index: true },
    fromUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    toUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amountMinor: { type: Number, required: true, min: 1 },
    currency: { type: String, default: 'INR' },
    methodNote: { type: String, default: null },
    status: { type: String, enum: ['pending', 'confirmed', 'disputed', 'voided'], default: 'pending' },
  },
  { timestamps: true }
);

const friendSchema = new Schema(
  {
    requesterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    addresseeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending' },
  },
  { timestamps: true }
);
friendSchema.index({ requesterId: 1, addresseeId: 1 }, { unique: true });

const trustedContactSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    email: { type: String, default: null },
  },
  { timestamps: true }
);

const searchHistorySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    query: { type: String, required: true, trim: true, maxlength: 120 },
  },
  { timestamps: true }
);

const eventCacheSchema = new Schema(
  {
    cityKey: { type: String, required: true, unique: true },
    city: { type: String, required: true },
    fetchedAt: { type: Date, required: true },
    events: { type: [Schema.Types.Mixed], default: [] },
  },
  { timestamps: true }
);

const ratingSchema = new Schema(
  {
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true, index: true },
    raterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rateeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['host', 'guest'], required: true },
    stars: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, default: '', maxlength: 400 },
  },
  { timestamps: true }
);
ratingSchema.index({ planId: 1, raterId: 1, rateeId: 1 }, { unique: true });

export const UserModel = mongoose.model('User', userSchema);
export const SessionModel = mongoose.model('Session', sessionSchema);
export const OtpTokenModel = mongoose.model('OtpToken', otpTokenSchema);
export const ProfileModel = mongoose.model('Profile', profileSchema);
export const DateProfileModel = mongoose.model('DateProfile', dateProfileSchema);
export const PlanModel = mongoose.model('Plan', planSchema);
export const PlanMembershipModel = mongoose.model('PlanMembership', planMembershipSchema);
export const DateInterestModel = mongoose.model('DateInterest', dateInterestSchema);
export const ConversationModel = mongoose.model('Conversation', conversationSchema);
export const MessageModel = mongoose.model('Message', messageSchema);
export const NotificationModel = mongoose.model('Notification', notificationSchema);
export const DeviceTokenModel = mongoose.model('DeviceToken', deviceTokenSchema);
export const NotificationPrefModel = mongoose.model('NotificationPref', notificationPrefSchema);
export const UserBlockModel = mongoose.model('UserBlock', userBlockSchema);
export const SafetyReportModel = mongoose.model('SafetyReport', safetyReportSchema);
export const SubscriptionModel = mongoose.model('Subscription', subscriptionSchema);
export const SavedItemModel = mongoose.model('SavedItem', savedItemSchema);
export const EventModel = mongoose.model('Event', eventSchema);
export const ExpenseModel = mongoose.model('Expense', expenseSchema);
export const SettlementModel = mongoose.model('Settlement', settlementSchema);
export const FriendModel = mongoose.model('Friend', friendSchema);
export const TrustedContactModel = mongoose.model('TrustedContact', trustedContactSchema);
export const SearchHistoryModel = mongoose.model('SearchHistory', searchHistorySchema);
export const EventCacheModel = mongoose.model('EventCache', eventCacheSchema);
export const RatingModel = mongoose.model('Rating', ratingSchema);

export type UserDoc = InferSchemaType<typeof userSchema>;
export type ProfileDoc = InferSchemaType<typeof profileSchema>;
export type DateProfileDoc = InferSchemaType<typeof dateProfileSchema>;
export type PlanDoc = InferSchemaType<typeof planSchema>;
