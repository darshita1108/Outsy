// OUTSY Date Mode Store — Persisted Activity-First 1-to-1 Date Experience.
// Strictly isolated from Social mode state (outseeStore). Shares only identity & global blocks.

import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_DATE_FILTERS,
  evaluateDateCompatibility,
  isMaterialDatePlanChange,
  makeBlockPairKey,
  makeDateNotifyDedupeKey,
  resolveDateCheckInStatus,
  validateDateAgeRange,
  type AttractionOption,
  type DateCheckInOutcome,
  type DateCheckInRecord,
  type DateConfirmationRecord,
  type DateConversationRecord,
  type DateDiscoverFilters,
  type DateInterestRecord,
  type DateMessageRecord,
  type DateModeStatus,
  type DateNotificationRecord,
  type DatePlanRecord,
  type DatePrivateFeedback,
  type DateUserProfile,
  type DateVibe,
  type DatingIntention,
  type GenderIdentity,
} from '../lib/dateCompatibility';

const STORAGE_KEY = 'outsy.date_mode.v1';

export interface DatePlanDraft {
  categorySlug: string;
  categoryName: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  area: string;
  venueName: string;
  locationTbd: boolean;
  budgetLabel: string;
  vibe?: DateVibe | null;
  coverImageUrl: string;
  planMinAge: number;
  planMaxAge: number;
  eligibleGenders: AttractionOption[];
  intentionOverride: DatingIntention | null;
  discloseIntention: boolean;
  verifiedOnly: boolean;
  manualEventUnverified?: boolean;
  updatedAt: string;
}

export interface DateSetupState {
  onboardingCompleted: boolean;
  dateModeStatus: DateModeStatus;
  genderIdentity: GenderIdentity;
  datingIntentions: DatingIntention[];
  openToIntentions: DatingIntention[];
  interestedIn: AttractionOption[];
  preferredMinAge: number;
  preferredMaxAge: number;
  preferredDistanceKm: number;
  preferredActivities: string[];
  idealFirstDate: string;
  prompts: Array<{ question: string; answer: string }>;
  discloseIntention: boolean;
  showAge: boolean;
  showLocation: boolean;
  optionalOrientationLabel: string;
}

export interface DateReportRecord {
  id: string;
  reporterId: string;
  targetType: 'user' | 'plan' | 'message';
  targetId: string;
  reason: string;
  description: string;
  createdAt: string;
}

interface PersistedDateState {
  hydrated: boolean;
  welcomeOverlayVisible: boolean; // transient UI flag shown briefly on Social -> Date switch
  prefs: DateSetupState;
  filters: DateDiscoverFilters;
  draft: DatePlanDraft | null;
  createdPlans: Record<string, DatePlanRecord>;
  savedPlanIds: string[];
  skippedPlanIds: string[];
  interests: Record<string, DateInterestRecord>; // keyed by interest.id
  confirmations: Record<string, DateConfirmationRecord>; // keyed by planId (1:1 guaranteed!)
  conversations: Record<string, DateConversationRecord>; // keyed by conversation.id
  messagesByConv: Record<string, DateMessageRecord[]>;
  checkIns: Record<string, DateCheckInRecord>; // keyed by planId
  notifications: DateNotificationRecord[];
  reports: DateReportRecord[];
}

export const DEFAULT_DATE_PREFS: DateSetupState = {
  onboardingCompleted: false,
  dateModeStatus: 'active',
  genderIdentity: 'prefer_not_to_say',
  datingIntentions: ['exploring', 'long_term'],
  openToIntentions: ['serious', 'open'],
  interestedIn: ['everyone'],
  preferredMinAge: 21,
  preferredMaxAge: 35,
  preferredDistanceKm: 25,
  preferredActivities: ['coffee-date', 'movie-date', 'dinner-date'],
  idealFirstDate: '',
  prompts: [],
  discloseIntention: true,
  showAge: true,
  showLocation: true,
  optionalOrientationLabel: '',
};

const EMPTY_STATE: PersistedDateState = {
  hydrated: false,
  welcomeOverlayVisible: false,
  prefs: DEFAULT_DATE_PREFS,
  filters: DEFAULT_DATE_FILTERS,
  draft: null,
  createdPlans: {},
  savedPlanIds: [],
  skippedPlanIds: [],
  interests: {},
  confirmations: {},
  conversations: {},
  messagesByConv: {},
  checkIns: {},
  notifications: [],
  reports: [],
};

function persist(state: PersistedDateState) {
  const { hydrated: _h, welcomeOverlayVisible: _w, ...serializable } = state;
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(serializable)).catch(() => {});
}

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function pushNotification(
  existing: DateNotificationRecord[],
  item: Omit<DateNotificationRecord, 'id' | 'read' | 'createdAt'>
): DateNotificationRecord[] {
  if (existing.some((n) => n.dedupeKey === item.dedupeKey)) return existing;
  return [
    {
      ...item,
      id: uid('dn'),
      read: false,
      createdAt: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, 120);
}

interface DateStoreActions {
  hydrate: () => Promise<void>;
  setWelcomeOverlayVisible: (visible: boolean) => void;
  updatePrefs: (patch: Partial<DateSetupState>) => void;
  setDateModeStatus: (status: DateModeStatus) => void;
  setFilters: (filters: DateDiscoverFilters) => void;
  resetFiltersToPrefs: () => void;
  saveDraft: (draft: DatePlanDraft | null) => void;

  // Save vs Skip (NEVER sends interest or notifies host!)
  toggleSavePlan: (planId: string) => boolean;
  removeSavedPlan: (planId: string) => void;
  skipPlan: (planId: string) => void;
  undoLastSkip: () => string | null;
  resetSkippedPlans: () => void;

  // Date Plan CRUD (strictly 1-to-1)
  publishDatePlan: (plan: DatePlanRecord) => { ok: true; plan: DatePlanRecord } | { ok: false; error: string };
  editDatePlan: (
    planId: string,
    patch: Partial<DatePlanRecord>
  ) => { ok: true; requiresReconfirmation: boolean } | { ok: false; error: string };
  cancelDatePlan: (planId: string, actorId: string) => { ok: true } | { ok: false; error: string };

  // Deliberate Date Interest Lifecycle
  sendDateInterest: (params: {
    plan: DatePlanRecord;
    creator: DateUserProfile;
    sender: DateUserProfile;
    introductionMessage: string;
    icebreaker?: string | null;
    voiceUri?: string | null;
    voiceDurationMs?: number | null;
    blockedIds: string[];
  }) => { ok: true; interest: DateInterestRecord } | { ok: false; error: string };
  withdrawDateInterest: (interestId: string, actorId: string) => { ok: true } | { ok: false; error: string };
  respondDateInterest: (params: {
    interestId: string;
    actorId: string;
    action: 'accept' | 'decline';
  }) => { ok: true; status: 'declined' | 'confirmation_pending' } | { ok: false; error: string };
  confirmDate: (params: {
    planId: string;
    actorId: string;
  }) => { ok: true; status: 'pending' | 'confirmed'; conversationId?: string } | { ok: false; error: string };
  cancelDateConnection: (planId: string, actorId: string) => void;
  closeDateWithKindNote: (params: {
    conversationId: string;
    senderId: string;
    noteText: string;
  }) => void;
  deleteDateConversation: (conversationId: string) => void;

  // Private 1-to-1 Date Conversations
  sendDateMessage: (params: {
    conversationId: string;
    senderId: string;
    text: string;
    voiceUri?: string | null;
    voiceDurationMs?: number | null;
    blockedIds: string[];
    simulateFail?: boolean;
  }) => { ok: true; message: DateMessageRecord } | { ok: false; error: string };
  submitDateCheckIn: (params: {
    planId: string;
    userId: string;
    outcome: DateCheckInOutcome;
    feedback?: DatePrivateFeedback;
  }) => DateCheckInRecord;
  retryDateMessage: (conversationId: string, messageId: string) => void;
  markDateConvRead: (conversationId: string, userId: string) => void;
  toggleMuteDateConv: (conversationId: string, userId: string) => void;

  // Safety & Notifications
  submitDateReport: (params: Omit<DateReportRecord, 'id' | 'createdAt'>) => DateReportRecord;
  markDateNotificationsRead: () => void;
  resetForTest: () => void;
}

export const useDateStore = create<PersistedDateState & DateStoreActions>((set, get) => ({
  ...EMPTY_STATE,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedDateState>;
        set({
          ...EMPTY_STATE,
          ...parsed,
          prefs: { ...DEFAULT_DATE_PREFS, ...(parsed.prefs ?? {}) },
          filters: { ...DEFAULT_DATE_FILTERS, ...(parsed.filters ?? {}) },
          hydrated: true,
        });
        return;
      }
    } catch {
      // Ignore corrupt cache safely
    }
    set({ hydrated: true });
  },

  setWelcomeOverlayVisible: (welcomeOverlayVisible) => set({ welcomeOverlayVisible }),

  updatePrefs: (patch) => {
    set((s) => {
      const nextAge = validateDateAgeRange(
        patch.preferredMinAge ?? s.prefs.preferredMinAge,
        patch.preferredMaxAge ?? s.prefs.preferredMaxAge
      );
      const safePatch = nextAge.ok
        ? { ...patch, preferredMinAge: nextAge.min, preferredMaxAge: nextAge.max }
        : { ...patch, preferredMinAge: s.prefs.preferredMinAge, preferredMaxAge: s.prefs.preferredMaxAge };
      const next = { ...s, prefs: { ...s.prefs, ...safePatch } };
      persist(next);
      return next;
    });
  },

  setDateModeStatus: (dateModeStatus) => {
    set((s) => {
      const next = { ...s, prefs: { ...s.prefs, dateModeStatus } };
      persist(next);
      return next;
    });
  },

  setFilters: (filters) => {
    set((s) => {
      const next = { ...s, filters };
      persist(next);
      return next;
    });
  },

  resetFiltersToPrefs: () => {
    set((s) => {
      const next = {
        ...s,
        filters: {
          ...DEFAULT_DATE_FILTERS,
          maxDistanceKm: s.prefs.preferredDistanceKm,
          minAge: s.prefs.preferredMinAge,
          maxAge: s.prefs.preferredMaxAge,
        },
      };
      persist(next);
      return next;
    });
  },

  saveDraft: (draft) => {
    set((s) => {
      const next = { ...s, draft };
      persist(next);
      return next;
    });
  },

  // Saving a plan NEVER creates an interest request or sends a notification!
  toggleSavePlan: (planId) => {
    let isSaved = false;
    set((s) => {
      const exists = s.savedPlanIds.includes(planId);
      isSaved = !exists;
      const savedPlanIds = exists
        ? s.savedPlanIds.filter((id) => id !== planId)
        : [planId, ...s.savedPlanIds];
      const next = { ...s, savedPlanIds };
      persist(next);
      return next;
    });
    return isSaved;
  },

  removeSavedPlan: (planId) => {
    set((s) => {
      const next = { ...s, savedPlanIds: s.savedPlanIds.filter((id) => id !== planId) };
      persist(next);
      return next;
    });
  },

  skipPlan: (planId) => {
    set((s) => {
      if (s.skippedPlanIds.includes(planId)) return s;
      const next = { ...s, skippedPlanIds: [...s.skippedPlanIds, planId] };
      persist(next);
      return next;
    });
  },

  undoLastSkip: () => {
    const skipped = get().skippedPlanIds;
    if (!skipped.length) return null;
    const restored = skipped[skipped.length - 1];
    set((s) => {
      const next = { ...s, skippedPlanIds: s.skippedPlanIds.slice(0, -1) };
      persist(next);
      return next;
    });
    return restored;
  },

  resetSkippedPlans: () => {
    set((s) => {
      const next = { ...s, skippedPlanIds: [] };
      persist(next);
      return next;
    });
  },

  publishDatePlan: (plan) => {
    if (plan.mode !== 'date') return { ok: false, error: 'Only Date plans can be published here.' };
    if (new Date(plan.startsAt).getTime() <= Date.now()) {
      return { ok: false, error: 'Please pick a future date and time.' };
    }
    const normalized: DatePlanRecord = {
      ...plan,
      maxAdditionalParticipants: 1,
      acceptedParticipantId: null,
      status: 'active',
      revision: 1,
      updatedAt: new Date().toISOString(),
    };
    set((s) => {
      if (s.createdPlans[normalized.id]) return s; // prevent duplicate publish
      const next = {
        ...s,
        createdPlans: { ...s.createdPlans, [normalized.id]: normalized },
        draft: null,
      };
      persist(next);
      return next;
    });
    return { ok: true, plan: normalized };
  },

  editDatePlan: (planId, patch) => {
    const existing = get().createdPlans[planId];
    if (!existing) return { ok: false, error: 'Date plan not found.' };
    const material = isMaterialDatePlanChange(existing, patch);
    const updated: DatePlanRecord = {
      ...existing,
      ...patch,
      maxAdditionalParticipants: 1,
      revision: material ? existing.revision + 1 : existing.revision,
      updatedAt: new Date().toISOString(),
    };

    set((s) => {
      const confirmations = { ...s.confirmations };
      let notifications = s.notifications;
      const conf = confirmations[planId];
      if (material && conf && conf.confirmationStatus === 'confirmed') {
        confirmations[planId] = {
          ...conf,
          participantAConfirmed: true,
          participantBConfirmed: false,
          confirmationStatus: 'reconfirmation_required',
          planRevision: updated.revision,
          updatedAt: new Date().toISOString(),
        };
        notifications = pushNotification(notifications, {
          recipientId: conf.participantB,
          type: 'date_updated',
          planId,
          title: 'Date details changed',
          body: `${updated.title} was updated. Please confirm the new details.`,
          dedupeKey: makeDateNotifyDedupeKey('date_updated', `${planId}-r${updated.revision}`, conf.participantB),
        });
      }
      const next = {
        ...s,
        createdPlans: { ...s.createdPlans, [planId]: updated },
        confirmations,
        notifications,
      };
      persist(next);
      return next;
    });
    return { ok: true, requiresReconfirmation: material };
  },

  cancelDatePlan: (planId, actorId) => {
    const existing = get().createdPlans[planId];
    if (!existing) return { ok: false, error: 'Date plan not found.' };
    if (existing.creatorId !== actorId) return { ok: false, error: 'Only the host can cancel this plan.' };

    set((s) => {
      const interests = { ...s.interests };
      let notifications = s.notifications;
      for (const [key, item] of Object.entries(interests)) {
        if (item.planId === planId && ['pending', 'accepted', 'confirmation_pending', 'confirmed'].includes(item.status)) {
          interests[key] = { ...item, status: 'cancelled', updatedAt: new Date().toISOString() };
          notifications = pushNotification(notifications, {
            recipientId: item.senderId,
            type: 'date_cancelled',
            planId,
            interestId: item.id,
            title: 'Date plan cancelled',
            body: `${existing.title} has been cancelled by the host.`,
            dedupeKey: makeDateNotifyDedupeKey('date_cancelled', planId, item.senderId),
          });
        }
      }
      const confirmations = { ...s.confirmations };
      if (confirmations[planId]) {
        confirmations[planId] = {
          ...confirmations[planId],
          confirmationStatus: 'cancelled',
          updatedAt: new Date().toISOString(),
        };
      }
      const conversations = { ...s.conversations };
      for (const [cid, conv] of Object.entries(conversations)) {
        if (conv.planId === planId) {
          conversations[cid] = { ...conv, status: 'cancelled', updatedAt: new Date().toISOString() };
        }
      }
      const next = {
        ...s,
        createdPlans: {
          ...s.createdPlans,
          [planId]: { ...existing, status: 'cancelled' as const, updatedAt: new Date().toISOString() },
        },
        interests,
        confirmations,
        conversations,
        notifications,
      };
      persist(next);
      return next;
    });
    return { ok: true };
  },

  sendDateInterest: ({ plan, creator, sender, introductionMessage, icebreaker, voiceUri, voiceDurationMs, blockedIds }) => {
    if (plan.creatorId === sender.userId) {
      return { ok: false, error: 'You cannot send interest to your own Date plan.' };
    }
    const blockedPairs = new Set(blockedIds.map((id) => makeBlockPairKey(sender.userId, id)));
    const compat = evaluateDateCompatibility({ plan, creator, viewer: sender, blockedPairs });
    if (!compat.compatible) {
      return { ok: false, error: 'This Date plan is no longer eligible for a request.' };
    }

    const dup = Object.values(get().interests).find(
      (i) =>
        i.planId === plan.id &&
        i.senderId === sender.userId &&
        ['pending', 'accepted', 'confirmation_pending', 'confirmed'].includes(i.status)
    );
    if (dup) return { ok: false, error: 'You have already sent interest for this Date plan.' };

    const nowIso = new Date().toISOString();
    const record: DateInterestRecord = {
      id: uid('di'),
      planId: plan.id,
      senderId: sender.userId,
      creatorId: plan.creatorId,
      senderName: sender.displayName,
      senderAge: sender.age,
      senderAvatarUrl: sender.avatarUrl ?? null,
      senderVerified: sender.verified,
      senderInterests: sender.interests,
      senderBio: sender.bio,
      icebreaker: icebreaker ?? null,
      introductionMessage: introductionMessage.trim().slice(0, 500),
      voiceUri: voiceUri ?? null,
      voiceDurationMs: voiceDurationMs ?? null,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
      expiresAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
    };

    set((s) => {
      const notifications = pushNotification(s.notifications, {
        recipientId: plan.creatorId,
        type: 'interest_received',
        planId: plan.id,
        interestId: record.id,
        title: 'New Date interest',
        body: `${sender.displayName} is interested in "${plan.title}".`,
        dedupeKey: makeDateNotifyDedupeKey('interest_received', record.id, plan.creatorId),
      });
      const next = {
        ...s,
        interests: { ...s.interests, [record.id]: record },
        notifications,
      };
      persist(next);
      return next;
    });

    return { ok: true, interest: record };
  },

  withdrawDateInterest: (interestId, actorId) => {
    const item = get().interests[interestId];
    if (!item) return { ok: false, error: 'Interest not found.' };
    if (item.senderId !== actorId) return { ok: false, error: 'Not authorized to withdraw.' };
    if (['declined', 'withdrawn', 'cancelled'].includes(item.status)) {
      return { ok: false, error: 'This request is already closed.' };
    }

    set((s) => {
      const createdPlans = { ...s.createdPlans };
      const confirmations = { ...s.confirmations };
      const conversations = { ...s.conversations };
      const pl = createdPlans[item.planId];
      if (pl && pl.acceptedParticipantId === actorId) {
        createdPlans[item.planId] = {
          ...pl,
          acceptedParticipantId: null,
          status: pl.status === 'filled' ? 'active' : pl.status,
          updatedAt: new Date().toISOString(),
        };
      }
      if (confirmations[item.planId]?.interestId === interestId) {
        confirmations[item.planId] = {
          ...confirmations[item.planId],
          confirmationStatus: 'cancelled',
          updatedAt: new Date().toISOString(),
        };
      }
      for (const [cid, conv] of Object.entries(conversations)) {
        if (conv.planId === item.planId) {
          conversations[cid] = { ...conv, status: 'cancelled', updatedAt: new Date().toISOString() };
        }
      }
      const next = {
        ...s,
        createdPlans,
        confirmations,
        conversations,
        interests: {
          ...s.interests,
          [interestId]: { ...item, status: 'withdrawn' as const, updatedAt: new Date().toISOString() },
        },
      };
      persist(next);
      return next;
    });
    return { ok: true };
  },

  respondDateInterest: ({ interestId, actorId, action }) => {
    const item = get().interests[interestId];
    if (!item) return { ok: false, error: 'Interest request not found.' };
    if (item.creatorId !== actorId) return { ok: false, error: 'Only the plan host can respond.' };
    if (item.status !== 'pending') return { ok: false, error: 'This request has already been handled.' };

    const plan = get().createdPlans[item.planId];
    if (action === 'decline') {
      set((s) => {
        const notifications = pushNotification(s.notifications, {
          recipientId: item.senderId,
          type: 'interest_declined',
          planId: item.planId,
          interestId,
          title: 'Request update',
          body: `The host chose another connection for "${plan?.title ?? 'this date'}".`,
          dedupeKey: makeDateNotifyDedupeKey('interest_declined', interestId, item.senderId),
        });
        const next = {
          ...s,
          interests: {
            ...s.interests,
            [interestId]: { ...item, status: 'declined' as const, updatedAt: new Date().toISOString() },
          },
          notifications,
        };
        persist(next);
        return next;
      });
      return { ok: true, status: 'declined' };
    }

    // Strict 1-to-1 capacity check!
    const existingConf = get().confirmations[item.planId];
    if (existingConf && existingConf.confirmationStatus !== 'cancelled' && existingConf.interestId !== interestId) {
      return { ok: false, error: 'This 1-to-1 Date plan already has an accepted participant.' };
    }
    if (plan?.acceptedParticipantId && plan.acceptedParticipantId !== item.senderId) {
      return { ok: false, error: 'This Date plan is already filled.' };
    }

    const nowIso = new Date().toISOString();
    const conf: DateConfirmationRecord = {
      id: existingConf?.id ?? uid('dc'),
      planId: item.planId,
      interestId,
      participantA: item.creatorId,
      participantB: item.senderId,
      participantAConfirmed: true,
      participantBConfirmed: false,
      confirmationStatus: 'pending',
      confirmedAt: null,
      planRevision: plan?.revision ?? 1,
      createdAt: existingConf?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    set((s) => {
      const createdPlans = { ...s.createdPlans };
      if (createdPlans[item.planId]) {
        createdPlans[item.planId] = {
          ...createdPlans[item.planId],
          acceptedParticipantId: item.senderId,
          updatedAt: nowIso,
        };
      }
      const notifications = pushNotification(s.notifications, {
        recipientId: item.senderId,
        type: 'confirmation_requested',
        planId: item.planId,
        interestId,
        title: 'You’re invited — confirm your date!',
        body: `Your interest in "${plan?.title ?? 'a Date plan'}" was accepted. Confirm to unlock private chat.`,
        dedupeKey: makeDateNotifyDedupeKey('confirmation_requested', interestId, item.senderId),
      });
      const next = {
        ...s,
        createdPlans,
        interests: {
          ...s.interests,
          [interestId]: { ...item, status: 'confirmation_pending' as const, updatedAt: nowIso },
        },
        confirmations: { ...s.confirmations, [item.planId]: conf },
        notifications,
      };
      persist(next);
      return next;
    });
    return { ok: true, status: 'confirmation_pending' };
  },

  confirmDate: ({ planId, actorId }) => {
    const conf = get().confirmations[planId];
    if (!conf) return { ok: false, error: 'No pending confirmation found for this Date plan.' };
    if (conf.confirmationStatus === 'cancelled') return { ok: false, error: 'This date was cancelled.' };
    if (actorId !== conf.participantA && actorId !== conf.participantB) {
      return { ok: false, error: 'You are not a participant of this date.' };
    }

    const updatedA = actorId === conf.participantA ? true : conf.participantAConfirmed;
    const updatedB = actorId === conf.participantB ? true : conf.participantBConfirmed;
    const bothConfirmed = updatedA && updatedB;
    const nowIso = new Date().toISOString();
    let unlockedConvId: string | undefined;

    set((s) => {
      const plan = s.createdPlans[planId];
      const existingConv = Object.values(s.conversations).find((c) => c.planId === planId);
      const conversations = { ...s.conversations };
      const createdPlans = { ...s.createdPlans };
      const interests = { ...s.interests };
      let notifications = s.notifications;
      const messagesByConv = { ...s.messagesByConv };

      if (bothConfirmed) {
        unlockedConvId = existingConv?.id ?? `dconv-${planId}`;
        if (!existingConv) {
          conversations[unlockedConvId] = {
            id: unlockedConvId,
            mode: 'date',
            planId,
            planTitle: plan?.title ?? 'Confirmed Date',
            planCoverUrl: plan?.coverImageUrl ?? 'local://mode-date',
            planStartsAt: plan?.startsAt ?? nowIso,
            planArea: plan?.area ?? '',
            participantA: conf.participantA,
            participantB: conf.participantB,
            status: 'active',
            mutedBy: [],
            unreadBy: {},
            lastMessagePreview: 'Date confirmed! Say hello and coordinate details.',
            lastMessageAt: nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          messagesByConv[unlockedConvId] = [
            {
              id: `sys-confirmed-${planId}`,
              conversationId: unlockedConvId,
              senderId: 'system',
              text: 'Both of you confirmed this date! Private chat is now open.',
              createdAt: nowIso,
              status: 'sent',
              isSystem: true,
            },
          ];
        } else {
          conversations[unlockedConvId] = {
            ...existingConv,
            status: 'active',
            updatedAt: nowIso,
          };
        }
        if (plan) {
          createdPlans[planId] = { ...plan, status: 'filled', updatedAt: nowIso };
        }
        if (interests[conf.interestId]) {
          interests[conf.interestId] = {
            ...interests[conf.interestId],
            status: 'confirmed',
            updatedAt: nowIso,
          };
        }
        for (const recipientId of [conf.participantA, conf.participantB]) {
          notifications = pushNotification(notifications, {
            recipientId,
            type: 'date_confirmed',
            planId,
            conversationId: unlockedConvId,
            title: 'Date confirmed!',
            body: `You both confirmed "${plan?.title ?? 'your date'}". Private chat is ready.`,
            dedupeKey: makeDateNotifyDedupeKey('date_confirmed', `${planId}-r${conf.planRevision}`, recipientId),
          });
        }
      }

      const next = {
        ...s,
        createdPlans,
        interests,
        conversations,
        messagesByConv,
        notifications,
        confirmations: {
          ...s.confirmations,
          [planId]: {
            ...conf,
            participantAConfirmed: updatedA,
            participantBConfirmed: updatedB,
            confirmationStatus: (bothConfirmed ? 'confirmed' : 'pending') as DateConfirmationRecord['confirmationStatus'],
            confirmedAt: bothConfirmed ? conf.confirmedAt ?? nowIso : null,
            updatedAt: nowIso,
          },
        },
      };
      persist(next);
      return next;
    });

    return { ok: true, status: bothConfirmed ? 'confirmed' : 'pending', conversationId: unlockedConvId };
  },

  cancelDateConnection: (planId, actorId) => {
    set((s) => {
      const conf = s.confirmations[planId];
      if (!conf || (actorId !== conf.participantA && actorId !== conf.participantB)) return s;
      const otherId = actorId === conf.participantA ? conf.participantB : conf.participantA;
      const nowIso = new Date().toISOString();
      const conversations = { ...s.conversations };
      for (const [cid, conv] of Object.entries(conversations)) {
        if (conv.planId === planId) {
          conversations[cid] = { ...conv, status: 'unmatched', updatedAt: nowIso };
        }
      }
      const createdPlans = { ...s.createdPlans };
      if (createdPlans[planId] && createdPlans[planId].status !== 'cancelled') {
        createdPlans[planId] = {
          ...createdPlans[planId],
          acceptedParticipantId: null,
          status: 'active',
          updatedAt: nowIso,
        };
      }
      const notifications = pushNotification(s.notifications, {
        recipientId: otherId,
        type: 'date_cancelled',
        planId,
        title: 'Date cancelled',
        body: 'The other participant cancelled this date connection.',
        dedupeKey: makeDateNotifyDedupeKey('date_cancelled', `conn-${planId}`, otherId),
      });
      const next = {
        ...s,
        createdPlans,
        conversations,
        confirmations: {
          ...s.confirmations,
          [planId]: { ...conf, confirmationStatus: 'cancelled' as const, updatedAt: nowIso },
        },
        notifications,
      };
      persist(next);
      return next;
    });
  },

  closeDateWithKindNote: ({ conversationId, senderId, noteText }) => {
    const conv = get().conversations[conversationId];
    if (!conv) return;
    const nowIso = new Date().toISOString();
    const kindMsg: DateMessageRecord = {
      id: uid('kind'),
      conversationId,
      senderId,
      text: noteText.trim(),
      createdAt: nowIso,
      status: 'sent',
    };
    const sysMsg: DateMessageRecord = {
      id: uid('sys-closed'),
      conversationId,
      senderId: 'system',
      text: 'This connection was closed gently. Wishing you both the best.',
      createdAt: nowIso,
      status: 'sent',
      isSystem: true,
    };
    set((s) => {
      const existing = s.messagesByConv[conversationId] ?? [];
      const next = {
        ...s,
        messagesByConv: {
          ...s.messagesByConv,
          [conversationId]: [...existing, kindMsg, sysMsg],
        },
        conversations: {
          ...s.conversations,
          [conversationId]: {
            ...conv,
            status: 'read_only' as const,
            lastMessagePreview: 'Connection closed gently',
            lastMessageAt: nowIso,
            updatedAt: nowIso,
          },
        },
      };
      persist(next);
      return next;
    });
  },

  deleteDateConversation: (conversationId) => {
    set((s) => {
      const conversations = { ...s.conversations };
      const messagesByConv = { ...s.messagesByConv };
      delete conversations[conversationId];
      delete messagesByConv[conversationId];
      const next = { ...s, conversations, messagesByConv };
      persist(next);
      return next;
    });
  },

  sendDateMessage: ({ conversationId, senderId, text, voiceUri, voiceDurationMs, blockedIds, simulateFail }) => {
    const clean = text.trim();
    if (!clean && !voiceUri) return { ok: false, error: 'Message cannot be empty.' };
    if (clean.length > 2000) return { ok: false, error: 'Message is too long (max 2,000 characters).' };

    const conv = get().conversations[conversationId];
    if (!conv || conv.mode !== 'date') return { ok: false, error: 'Conversation not found.' };
    if (senderId !== conv.participantA && senderId !== conv.participantB) {
      return { ok: false, error: 'You do not have access to this private conversation.' };
    }
    const otherId = senderId === conv.participantA ? conv.participantB : conv.participantA;
    if (blockedIds.includes(otherId)) {
      return { ok: false, error: 'Messaging is unavailable because a block is active.' };
    }
    if (conv.status !== 'active') {
      return { ok: false, error: 'This conversation is closed.' };
    }

    const msg: DateMessageRecord = {
      id: uid('dm'),
      conversationId,
      senderId,
      text: clean,
      voiceUri: voiceUri ?? null,
      voiceDurationMs: voiceDurationMs ?? null,
      createdAt: new Date().toISOString(),
      status: simulateFail ? 'failed' : 'sent',
    };
    const preview = clean || 'Voice note';

    set((s) => {
      const existing = s.messagesByConv[conversationId] ?? [];
      const unreadBy = { ...conv.unreadBy };
      if (!simulateFail) unreadBy[otherId] = (unreadBy[otherId] ?? 0) + 1;
      const notifications = !simulateFail
        ? pushNotification(s.notifications, {
            recipientId: otherId,
            type: 'date_message',
            planId: conv.planId,
            conversationId,
            title: 'New Date message',
            body: `New message about "${conv.planTitle}".`,
            dedupeKey: makeDateNotifyDedupeKey('date_message', msg.id, otherId),
          })
        : s.notifications;
      const next = {
        ...s,
        messagesByConv: { ...s.messagesByConv, [conversationId]: [...existing, msg] },
        conversations: {
          ...s.conversations,
          [conversationId]: {
            ...conv,
            unreadBy,
            lastMessagePreview: simulateFail ? conv.lastMessagePreview : preview,
            lastMessageAt: simulateFail ? conv.lastMessageAt : msg.createdAt,
            updatedAt: msg.createdAt,
          },
        },
        notifications,
      };
      persist(next);
      return next;
    });

    return simulateFail ? { ok: false, error: 'Failed to send. Tap to retry.' } : { ok: true, message: msg };
  },

  submitDateCheckIn: ({ planId, userId, outcome, feedback }) => {
    const existing = get().checkIns[planId];
    const conf = get().confirmations[planId];
    const responses: Record<string, DateCheckInOutcome> = {
      ...(existing?.responses ?? {}),
      [userId]: outcome,
    };
    const feedbackMap: Record<string, DatePrivateFeedback> = {
      ...(existing?.feedback ?? {}),
      ...(feedback ? { [userId]: feedback } : {}),
    };
    const resolvedStatus = conf
      ? resolveDateCheckInStatus(responses, [conf.participantA, conf.participantB])
      : 'pending';
    const rec: DateCheckInRecord = {
      planId,
      responses,
      feedback: feedbackMap,
      resolvedStatus,
      updatedAt: new Date().toISOString(),
    };
    set((s) => {
      const createdPlans = { ...s.createdPlans };
      if (resolvedStatus === 'completed' && createdPlans[planId]) {
        createdPlans[planId] = {
          ...createdPlans[planId],
          status: 'completed',
          updatedAt: rec.updatedAt,
        };
      }
      const next = {
        ...s,
        createdPlans,
        checkIns: { ...s.checkIns, [planId]: rec },
      };
      persist(next);
      return next;
    });
    return rec;
  },

  retryDateMessage: (conversationId, messageId) => {
    set((s) => {
      const list = s.messagesByConv[conversationId] ?? [];
      const updated = list.map((m) => (m.id === messageId ? { ...m, status: 'sent' as const } : m));
      const target = updated.find((m) => m.id === messageId);
      const conv = s.conversations[conversationId];
      const next = {
        ...s,
        messagesByConv: { ...s.messagesByConv, [conversationId]: updated },
        conversations: conv && target
          ? {
              ...s.conversations,
              [conversationId]: {
                ...conv,
                lastMessagePreview: target.text,
                lastMessageAt: target.createdAt,
              },
            }
          : s.conversations,
      };
      persist(next);
      return next;
    });
  },

  markDateConvRead: (conversationId, userId) => {
    set((s) => {
      const conv = s.conversations[conversationId];
      if (!conv || !conv.unreadBy[userId]) return s;
      const unreadBy = { ...conv.unreadBy, [userId]: 0 };
      const next = {
        ...s,
        conversations: { ...s.conversations, [conversationId]: { ...conv, unreadBy } },
      };
      persist(next);
      return next;
    });
  },

  toggleMuteDateConv: (conversationId, userId) => {
    set((s) => {
      const conv = s.conversations[conversationId];
      if (!conv) return s;
      const muted = conv.mutedBy.includes(userId);
      const mutedBy = muted ? conv.mutedBy.filter((x) => x !== userId) : [...conv.mutedBy, userId];
      const next = {
        ...s,
        conversations: { ...s.conversations, [conversationId]: { ...conv, mutedBy } },
      };
      persist(next);
      return next;
    });
  },

  submitDateReport: (params) => {
    const rec: DateReportRecord = { ...params, id: uid('drep'), createdAt: new Date().toISOString() };
    set((s) => {
      const next = { ...s, reports: [rec, ...s.reports] };
      persist(next);
      return next;
    });
    return rec;
  },

  markDateNotificationsRead: () => {
    set((s) => {
      const next = { ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) };
      persist(next);
      return next;
    });
  },

  resetForTest: () => {
    set({ ...EMPTY_STATE, hydrated: true });
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  },
}));
