import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DemoParticipantPreview, DemoPlan } from '../data/demoData';
import type { TicketArrangement } from '../data/createPlanCatalog';
import { calculatePlanSpots, validateReducedCapacity } from '../lib/planMath';
import { dedupeMessagesById, makeDirectPairKey } from '../lib/messaging';

const OUTSEE_KEY = 'outsee.client_state.v1';

export type LocalJoinRequestStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'withdrawn';

export interface LocalJoinRequest {
  id: string;
  planId: string;
  status: LocalJoinRequestStatus;
  message?: string;
  voiceUri?: string | null;
  voiceDurationMs?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface HostIncomingRequest {
  id: string;
  planId: string;
  requesterId: string;
  requesterName: string;
  requesterAge?: number | null;
  requesterAvatar?: string | null;
  requesterBio?: string | null;
  requesterVerified?: boolean;
  message?: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  updatedAt: string;
}

export interface LocalGroupChatMessage {
  id: string;
  planId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string | null;
  text: string;
  createdAt: string;
  isSystem?: boolean;
  systemEventType?: 'created' | 'joined' | 'updated' | 'full' | 'cancelled' | 'removed' | 'left';
  deliveryStatus?: 'sending' | 'sent' | 'failed';
  deletedForMe?: boolean;
}

export interface DirectConversationMeta {
  id: string;
  pairKey: string;
  otherUserId: string;
  otherUserName: string;
  otherUserAvatar?: string | null;
  otherUserCity?: string | null;
  otherUserVerified?: boolean;
  lastMessageText: string;
  lastMessageAt: string;
  unreadCount: number;
  lastReadAt: string;
  muted: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DirectChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  voiceUri?: string | null;
  voiceDurationMs?: number | null;
  createdAt: string;
  deliveryStatus: 'sending' | 'sent' | 'delivered' | 'failed';
  deletedForMe?: boolean;
}

export interface PlanGroupMeta {
  planId: string;
  unreadCount: number;
  lastReadAt: string;
  muted: boolean;
  archived: boolean;
  revokedUserIds: string[];
}

export interface LocalNotification {
  id: string;
  title: string;
  body: string;
  created_at: string;
  is_read: boolean;
  type: 'plan_published' | 'join_request' | 'request_accepted' | 'request_declined' | 'plan_updated' | 'plan_cancelled' | 'system';
  planId?: string;
}

export interface CreatePlanDraft {
  stage: 1 | 2 | 3 | 4;
  path: 'event' | 'custom' | null;
  categoryKey: string | null;
  customCategoryName: string;
  selectedEventId: string | null;
  selectedEventName: string;
  movieManual: {
    active: boolean;
    movieName: string;
    language: string;
    cinema: string;
    showtime: string;
  };
  ticketArrangement: TicketArrangement;
  title: string;
  coverImageUri: string | null;
  dateStr: string;
  timeStr: string;
  timePreset: 'morning' | 'afternoon' | 'evening' | 'custom';
  locationCity: string;
  locationArea: string;
  locationVenue: string;
  locationCoords: { latitude: number; longitude: number } | null;
  locationTbd: boolean;
  isPrivateVenue: boolean;
  privateAddress: string;
  description: string;
  extraPeople: number;
  genderPreference: 'any' | 'women' | 'men';
  useCustomAge: boolean;
  minAge: number;
  maxAge: number;
  budgetOption: string;
  customBudget: string;
  categoryDetails: Record<string, string>;
  dressCode: string;
  thingsToBring: string;
  specialInstructions: string;
  additionalNotes: string;
  updatedAt: string;
}

export interface LocalOrganizerMessage {
  id: string;
  planId: string;
  hostId: string;
  hostName: string;
  hostAvatar?: string | null;
  sender: 'me' | 'host';
  text?: string;
  voiceUri?: string | null;
  voiceDurationMs?: number | null;
  createdAt: string;
  status: 'sent' | 'delivered';
  read: boolean;
}

export type DiscoverWhenFilter = 'any' | 'today' | 'weekend' | 'next7' | 'custom';
export type DiscoverSortOption = 'recommended' | 'soonest' | 'nearest';

export interface DiscoverFilters {
  categories: string[];
  when: DiscoverWhenFilter;
  customDate: string; // YYYY-MM-DD
  maxDistanceKm: number | null;
  minAge: number | null;
  maxAge: number | null;
  minBudget: string; // INR string
  maxBudget: string; // INR string
  onlyOpenSpots: boolean;
  sort: DiscoverSortOption;
}

export const DEFAULT_DISCOVER_FILTERS: DiscoverFilters = {
  categories: [],
  when: 'any',
  customDate: '',
  maxDistanceKm: null,
  minAge: null,
  maxAge: null,
  minBudget: '',
  maxBudget: '',
  onlyOpenSpots: true,
  sort: 'recommended',
};

export interface ProfilePhotoItem {
  id: string;
  uri: string;
  caption?: string;
}

export interface ProfilePromptAnswer {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export interface RichUserProfile {
  dateOfBirth: string; // YYYY-MM-DD (never exposed publicly!)
  gender: string;
  locality: string;
  hometown: string;
  occupation: string;
  industry: string;
  education: string;
  languages: string;
  bio: string;
  photos: ProfilePhotoItem[];
  favouriteInterests: string[];
  prompts: ProfilePromptAnswer[];
  lookingFor: string[];
  lifestyle: {
    favouriteMusic: string;
    favouriteMovies: string;
    favouriteCuisines: string;
    travelStyle: string;
    weekendVibe: string;
  };
}

export interface ProfileVisibilitySettings {
  profileVisible: boolean;
  showAge: boolean;
  showInterests: boolean;
  showActivity: boolean;
  showLifestyle: boolean;
  showLocation: boolean;
  allowDirectMessages: boolean;
}

export interface LocalNotificationPrefs {
  pushEnabled: boolean;
  directMessages: boolean;
  planGroupMessages: boolean;
  joinRequestUpdates: boolean;
  planUpdates: boolean;
  recommendations: boolean;
  socialActivity: boolean;
  marketing: boolean;
}

export const DEFAULT_RICH_PROFILE: RichUserProfile = {
  dateOfBirth: '',
  gender: '',
  locality: '',
  hometown: '',
  occupation: '',
  industry: '',
  education: '',
  languages: '',
  bio: '',
  photos: [],
  favouriteInterests: [],
  prompts: [],
  lookingFor: [],
  lifestyle: {
    favouriteMusic: '',
    favouriteMovies: '',
    favouriteCuisines: '',
    travelStyle: '',
    weekendVibe: '',
  },
};

export const DEFAULT_PROFILE_VISIBILITY: ProfileVisibilitySettings = {
  profileVisible: true,
  showAge: true,
  showInterests: true,
  showActivity: true,
  showLifestyle: true,
  showLocation: true,
  allowDirectMessages: true,
};

export const DEFAULT_LOCAL_NOTIF_PREFS: LocalNotificationPrefs = {
  pushEnabled: true,
  directMessages: true,
  planGroupMessages: true,
  joinRequestUpdates: true,
  planUpdates: true,
  recommendations: true,
  socialActivity: true,
  marketing: false,
};

export interface LocalDatePreferences {
  displayName: string;
  bio: string;
  intention: 'long_term' | 'meaningful_connection' | 'short_term_open' | 'figuring_out' | 'casual';
  interestedIn: string[];
  minAge: number;
  maxAge: number;
  maxDistanceKm: number;
  promptQuestion?: string;
  promptAnswer?: string;
}

interface OutseePersistedState {
  onboardingCompleted: boolean;
  selectedMode: 'social' | 'date';
  selectedModes: Array<'social' | 'date'>;
  fullName: string;
  city: string;
  coords: { latitude: number; longitude: number } | null;
  interests: string[];
  customInterests: string[];
  dateOnboardingCompleted: boolean;
  datePreferences: LocalDatePreferences | null;
  previewGuestActive: boolean;
  interestedPlanIds: string[];
  skippedPlanIds: string[];
  undoStack: string[];
  joinRequests: Record<string, LocalJoinRequest>;
  organizerMessages: Record<string, LocalOrganizerMessage[]>;
  blockedHostIds: string[];
  discoverFilters: DiscoverFilters;
  // Canonical shared Create Plan & Host Management state
  createdPlans: DemoPlan[];
  privateAddresses: Record<string, string>;
  planDraft: CreatePlanDraft | null;
  hostIncomingRequests: Record<string, HostIncomingRequest[]>;
  interestedCountsByPlan: Record<string, number>;
  groupChatsByPlan: Record<string, LocalGroupChatMessage[]>;
  planGroupMetaByPlan: Record<string, PlanGroupMeta>;
  directConversations: Record<string, DirectConversationMeta>;
  directMessages: Record<string, DirectChatMessage[]>;
  planNotifications: LocalNotification[];
  richProfile: RichUserProfile;
  profileVisibility: ProfileVisibilitySettings;
  localNotifPrefs: LocalNotificationPrefs;
}

interface OutseeStore extends OutseePersistedState {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  saveOnboardingState: (patch: {
    selectedMode: 'social' | 'date';
    selectedModes?: Array<'social' | 'date'>;
    fullName?: string;
    city: string;
    coords?: { latitude: number; longitude: number } | null;
    interests: string[];
    customInterests: string[];
    previewGuestActive?: boolean;
  }) => void;
  updateProfileLocal: (patch: {
    fullName?: string;
    city?: string;
    coords?: { latitude: number; longitude: number } | null;
    interests?: string[];
    customInterests?: string[];
  }) => void;
  saveDateSetup: (prefs: LocalDatePreferences) => void;
  setPreviewGuestActive: (active: boolean) => void;
  resetOnboardingForTest: () => void;

  // Interested (strictly separate from Join Request!)
  addInterested: (planId: string) => void;
  removeInterested: (planId: string) => void;
  toggleInterested: (planId: string) => boolean;
  /** Atomic save-to-Interested + advance past card in ONE state update (smooth 60fps swipe) */
  markInterestedAndSkip: (planId: string) => void;

  // Skip & Undo
  skipPlanLocal: (planId: string) => void;
  undoLastSkip: () => string | null;
  resetSkippedLocal: () => void;

  // Join Requests (strictly separate from Interested & Organizer messages!)
  createJoinRequestLocal: (planId: string, message?: string, voiceUri?: string | null, voiceDurationMs?: number | null) => LocalJoinRequest;
  withdrawJoinRequestLocal: (planId: string) => void;
  setJoinRequestStatusLocal: (planId: string, status: LocalJoinRequestStatus) => void;

  // Organizer Contact Messages (never creates a join request!)
  sendOrganizerMessageLocal: (input: {
    planId: string;
    hostId: string;
    hostName: string;
    hostAvatar?: string | null;
    text?: string;
    voiceUri?: string | null;
    voiceDurationMs?: number | null;
  }) => LocalOrganizerMessage;
  markOrganizerThreadRead: (planId: string) => void;
  blockHostLocal: (hostId: string) => void;
  unblockHostLocal: (hostId: string) => void;

  // Filters (persisted across sheet close/reopen & restarts)
  setDiscoverFilters: (filters: DiscoverFilters) => void;
  resetDiscoverFilters: () => void;

  // Create Plan Drafts
  savePlanDraft: (draft: CreatePlanDraft) => void;
  clearPlanDraft: () => void;

  // Canonical Published Plans, Host Management & Privacy
  publishCreatedPlan: (plan: DemoPlan, privateAddress?: string | null) => boolean;
  editCreatedPlan: (
    planId: string,
    patch: Partial<DemoPlan> & { extraPeople?: number },
    privateAddress?: string | null
  ) => { ok: true; plan: DemoPlan } | { ok: false; error: string };
  cancelCreatedPlan: (planId: string, reason?: string) => void;
  addIncomingJoinRequest: (planId: string, req: Omit<HostIncomingRequest, 'id' | 'planId' | 'status' | 'createdAt' | 'updatedAt'>) => HostIncomingRequest;
  acceptIncomingRequest: (planId: string, requestId: string) => { ok: true } | { ok: false; error: string };
  declineIncomingRequest: (planId: string, requestId: string) => void;
  removeAcceptedParticipant: (planId: string, userId: string) => void;
  addGroupChatMessage: (planId: string, senderName: string, text: string, senderId?: string, senderAvatar?: string | null) => void;
  markGroupRead: (planId: string) => void;
  toggleGroupMute: (planId: string) => void;
  leavePlanGroup: (planId: string, userId: string, userName: string) => void;
  markAllPlanNotifsRead: () => void;

  // Canonical Direct Messaging (1 unique conversation per user pair!)
  openOrCreateDirectConversation: (otherUser: {
    id: string;
    name: string;
    avatar?: string | null;
    city?: string | null;
    verified?: boolean;
  }) => { ok: true; conversationId: string } | { ok: false; error: string };
  sendDirectMessage: (
    conversationId: string,
    text: string,
    opts?: { simulateOffline?: boolean; voiceUri?: string | null; voiceDurationMs?: number | null }
  ) => DirectChatMessage | null;
  retryDirectMessage: (conversationId: string, messageId: string) => void;
  markDirectRead: (conversationId: string) => void;
  toggleDirectMute: (conversationId: string) => void;
  toggleDirectArchive: (conversationId: string) => void;
  clearDirectChat: (conversationId: string) => void;
  deleteDirectMessageForMe: (conversationId: string, messageId: string) => void;
  receiveDirectMessage: (
    conversationId: string,
    senderId: string,
    text: string
  ) => void;

  // Premium Profile, Media, Prompts, Privacy & Notification Prefs
  updateRichProfile: (patch: Partial<RichUserProfile>) => void;
  addProfilePhoto: (uri: string, caption?: string) => void;
  removeProfilePhoto: (photoId: string) => void;
  setPrimaryProfilePhoto: (photoId: string) => void;
  moveProfilePhoto: (photoId: string, direction: 'left' | 'right') => void;
  updateProfilePhotoCaption: (photoId: string, caption: string) => void;
  upsertProfilePrompt: (prompt: Omit<ProfilePromptAnswer, 'id'> & { id?: string }) => void;
  deleteProfilePrompt: (promptId: string) => void;
  toggleFavouriteInterest: (interest: string) => void;
  updateProfileVisibility: (patch: Partial<ProfileVisibilitySettings>) => void;
  updateLocalNotifPrefs: (patch: Partial<LocalNotificationPrefs>) => void;
}

const INITIAL_PERSISTED: OutseePersistedState = {
  onboardingCompleted: false,
  selectedMode: 'social',
  selectedModes: ['social'],
  fullName: '',
  city: 'Pune',
  coords: { latitude: 18.5362, longitude: 73.8939 }, // Koregaon Park area approx
  interests: [],
  customInterests: [],
  dateOnboardingCompleted: false,
  datePreferences: null,
  previewGuestActive: false,
  interestedPlanIds: [],
  skippedPlanIds: [],
  undoStack: [],
  joinRequests: {},
  organizerMessages: {},
  blockedHostIds: [],
  discoverFilters: DEFAULT_DISCOVER_FILTERS,
  createdPlans: [],
  privateAddresses: {},
  planDraft: null,
  hostIncomingRequests: {},
  interestedCountsByPlan: {},
  groupChatsByPlan: {},
  planGroupMetaByPlan: {},
  directConversations: {},
  directMessages: {},
  planNotifications: [],
  richProfile: DEFAULT_RICH_PROFILE,
  profileVisibility: DEFAULT_PROFILE_VISIBILITY,
  localNotifPrefs: DEFAULT_LOCAL_NOTIF_PREFS,
};

function persist(state: OutseeStore) {
  const snapshot: OutseePersistedState = {
    onboardingCompleted: state.onboardingCompleted,
    selectedMode: state.selectedMode,
    selectedModes: state.selectedModes,
    fullName: state.fullName,
    city: state.city,
    coords: state.coords,
    interests: state.interests,
    customInterests: state.customInterests,
    dateOnboardingCompleted: state.dateOnboardingCompleted,
    datePreferences: state.datePreferences,
    previewGuestActive: state.previewGuestActive,
    interestedPlanIds: state.interestedPlanIds,
    skippedPlanIds: state.skippedPlanIds,
    undoStack: state.undoStack,
    joinRequests: state.joinRequests,
    organizerMessages: state.organizerMessages,
    blockedHostIds: state.blockedHostIds,
    discoverFilters: state.discoverFilters,
    createdPlans: state.createdPlans,
    privateAddresses: state.privateAddresses,
    planDraft: state.planDraft,
    hostIncomingRequests: state.hostIncomingRequests,
    interestedCountsByPlan: state.interestedCountsByPlan,
    groupChatsByPlan: state.groupChatsByPlan,
    planGroupMetaByPlan: state.planGroupMetaByPlan,
    directConversations: state.directConversations,
    directMessages: state.directMessages,
    planNotifications: state.planNotifications,
    richProfile: state.richProfile,
    profileVisibility: state.profileVisibility,
    localNotifPrefs: state.localNotifPrefs,
  };
  AsyncStorage.setItem(OUTSEE_KEY, JSON.stringify(snapshot)).catch(() => {});
}

export const useOutseeStore = create<OutseeStore>((set, get) => ({
  ...INITIAL_PERSISTED,
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(OUTSEE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<OutseePersistedState>;
        set({
          ...INITIAL_PERSISTED,
          ...parsed,
          discoverFilters: {
            ...DEFAULT_DISCOVER_FILTERS,
            ...(parsed.discoverFilters ?? {}),
          },
          interestedPlanIds: Array.isArray(parsed.interestedPlanIds)
            ? Array.from(new Set(parsed.interestedPlanIds))
            : [],
          skippedPlanIds: Array.isArray(parsed.skippedPlanIds)
            ? Array.from(new Set(parsed.skippedPlanIds))
            : [],
          undoStack: Array.isArray(parsed.undoStack) ? parsed.undoStack : [],
          joinRequests: parsed.joinRequests && typeof parsed.joinRequests === 'object' ? parsed.joinRequests : {},
          organizerMessages:
            parsed.organizerMessages && typeof parsed.organizerMessages === 'object'
              ? parsed.organizerMessages
              : {},
          blockedHostIds: Array.isArray(parsed.blockedHostIds) ? parsed.blockedHostIds : [],
          createdPlans: Array.isArray(parsed.createdPlans) ? parsed.createdPlans : [],
          privateAddresses:
            parsed.privateAddresses && typeof parsed.privateAddresses === 'object'
              ? parsed.privateAddresses
              : {},
          planDraft: parsed.planDraft ?? null,
          hostIncomingRequests:
            parsed.hostIncomingRequests && typeof parsed.hostIncomingRequests === 'object'
              ? parsed.hostIncomingRequests
              : {},
          interestedCountsByPlan:
            parsed.interestedCountsByPlan && typeof parsed.interestedCountsByPlan === 'object'
              ? parsed.interestedCountsByPlan
              : {},
          groupChatsByPlan:
            parsed.groupChatsByPlan && typeof parsed.groupChatsByPlan === 'object'
              ? parsed.groupChatsByPlan
              : {},
          planGroupMetaByPlan:
            parsed.planGroupMetaByPlan && typeof parsed.planGroupMetaByPlan === 'object'
              ? parsed.planGroupMetaByPlan
              : {},
          directConversations:
            parsed.directConversations && typeof parsed.directConversations === 'object'
              ? parsed.directConversations
              : {},
          directMessages:
            parsed.directMessages && typeof parsed.directMessages === 'object'
              ? parsed.directMessages
              : {},
          planNotifications: Array.isArray(parsed.planNotifications) ? parsed.planNotifications : [],
          richProfile: {
            ...DEFAULT_RICH_PROFILE,
            ...(parsed.richProfile ?? {}),
            lifestyle: {
              ...DEFAULT_RICH_PROFILE.lifestyle,
              ...(parsed.richProfile?.lifestyle ?? {}),
            },
            photos: Array.isArray(parsed.richProfile?.photos) ? parsed.richProfile!.photos : [],
            prompts: Array.isArray(parsed.richProfile?.prompts) ? parsed.richProfile!.prompts : [],
            lookingFor: Array.isArray(parsed.richProfile?.lookingFor) ? parsed.richProfile!.lookingFor : [],
            favouriteInterests: Array.isArray(parsed.richProfile?.favouriteInterests)
              ? parsed.richProfile!.favouriteInterests
              : [],
          },
          profileVisibility: {
            ...DEFAULT_PROFILE_VISIBILITY,
            ...(parsed.profileVisibility ?? {}),
          },
          localNotifPrefs: {
            ...DEFAULT_LOCAL_NOTIF_PREFS,
            ...(parsed.localNotifPrefs ?? {}),
          },
        });
      }
    } catch {
      // Fall back to defaults cleanly
    } finally {
      set({ hydrated: true });
    }
  },

  saveOnboardingState: (patch) => {
    set((s) => {
      const next = {
        ...s,
        onboardingCompleted: true,
        selectedMode: patch.selectedMode,
        selectedModes: patch.selectedModes?.length ? Array.from(new Set(patch.selectedModes)) : [patch.selectedMode],
        fullName: patch.fullName ?? s.fullName,
        city: patch.city || s.city || 'Pune',
        coords: patch.coords !== undefined ? patch.coords : s.coords,
        interests: Array.from(new Set(patch.interests)),
        customInterests: Array.from(new Set(patch.customInterests)),
        previewGuestActive: patch.previewGuestActive ?? s.previewGuestActive,
      };
      persist(next);
      return next;
    });
  },

  updateProfileLocal: (patch) => {
    set((s) => {
      const next = {
        ...s,
        fullName: patch.fullName ?? s.fullName,
        city: patch.city ?? s.city,
        coords: patch.coords !== undefined ? patch.coords : s.coords,
        interests: patch.interests ? Array.from(new Set(patch.interests)) : s.interests,
        customInterests: patch.customInterests
          ? Array.from(new Set(patch.customInterests))
          : s.customInterests,
      };
      persist(next);
      return next;
    });
  },

  saveDateSetup: (prefs) => {
    set((s) => {
      const next = {
        ...s,
        dateOnboardingCompleted: true,
        datePreferences: prefs,
      };
      persist(next);
      return next;
    });
  },

  setPreviewGuestActive: (active) => {
    set((s) => {
      const next = { ...s, previewGuestActive: active };
      persist(next);
      return next;
    });
  },

  resetOnboardingForTest: () => {
    set((s) => {
      const next = {
        ...s,
        onboardingCompleted: false,
        previewGuestActive: false,
      };
      persist(next);
      return next;
    });
  },

  addInterested: (planId) => {
    set((s) => {
      if (s.interestedPlanIds.includes(planId)) return s;
      const next = {
        ...s,
        interestedPlanIds: [planId, ...s.interestedPlanIds],
      };
      persist(next);
      return next;
    });
  },

  removeInterested: (planId) => {
    set((s) => {
      const next = {
        ...s,
        interestedPlanIds: s.interestedPlanIds.filter((id) => id !== planId),
      };
      persist(next);
      return next;
    });
  },

  toggleInterested: (planId) => {
    const exists = get().interestedPlanIds.includes(planId);
    if (exists) {
      get().removeInterested(planId);
      return false;
    }
    get().addInterested(planId);
    return true;
  },

  markInterestedAndSkip: (planId) => {
    set((s) => {
      const interested = s.interestedPlanIds.includes(planId)
        ? s.interestedPlanIds
        : [planId, ...s.interestedPlanIds];
      const skipped = s.skippedPlanIds.includes(planId)
        ? s.skippedPlanIds
        : [...s.skippedPlanIds, planId];
      const undo = [...s.undoStack.filter((id) => id !== planId), planId];
      const next = { ...s, interestedPlanIds: interested, skippedPlanIds: skipped, undoStack: undo };
      // Persist asynchronously after the current frame so swiping stays silky 60fps
      setTimeout(() => persist(next), 0);
      return next;
    });
  },

  skipPlanLocal: (planId) => {
    set((s) => {
      const skipped = s.skippedPlanIds.includes(planId)
        ? s.skippedPlanIds
        : [...s.skippedPlanIds, planId];
      const undo = [...s.undoStack.filter((id) => id !== planId), planId];
      const next = { ...s, skippedPlanIds: skipped, undoStack: undo };
      persist(next);
      return next;
    });
  },

  undoLastSkip: () => {
    const stack = get().undoStack;
    if (stack.length === 0) return null;
    const lastId = stack[stack.length - 1];
    set((s) => {
      const next = {
        ...s,
        undoStack: s.undoStack.slice(0, -1),
        skippedPlanIds: s.skippedPlanIds.filter((id) => id !== lastId),
      };
      persist(next);
      return next;
    });
    return lastId;
  },

  resetSkippedLocal: () => {
    set((s) => {
      const next = { ...s, skippedPlanIds: [], undoStack: [] };
      persist(next);
      return next;
    });
  },

  createJoinRequestLocal: (planId, message, voiceUri, voiceDurationMs) => {
    const existing = get().joinRequests[planId];
    if (existing && (existing.status === 'pending' || existing.status === 'accepted')) {
      return existing;
    }
    const nowIso = new Date().toISOString();
    const req: LocalJoinRequest = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      planId,
      status: 'pending',
      message: message?.trim() || undefined,
      voiceUri: voiceUri ?? null,
      voiceDurationMs: voiceDurationMs ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    set((s) => {
      const planTitle =
        s.createdPlans.find((p) => p.id === planId)?.title ?? 'a Social plan';
      const notif: LocalNotification = {
        id: `notif-req-${req.id}`,
        title: 'Join request sent',
        body: `Your request for "${planTitle}" is pending host review.`,
        planId,
        type: 'join_request',
        is_read: false,
        created_at: nowIso,
      };
      const next = {
        ...s,
        joinRequests: { ...s.joinRequests, [planId]: req },
        planNotifications: [notif, ...s.planNotifications].slice(0, 60),
      };
      persist(next);
      return next;
    });
    return req;
  },

  withdrawJoinRequestLocal: (planId) => {
    set((s) => {
      const existing = s.joinRequests[planId];
      if (!existing) return s;
      const next = {
        ...s,
        joinRequests: {
          ...s.joinRequests,
          [planId]: { ...existing, status: 'withdrawn' as const, updatedAt: new Date().toISOString() },
        },
      };
      persist(next);
      return next;
    });
  },

  setJoinRequestStatusLocal: (planId, status) => {
    set((s) => {
      const existing = s.joinRequests[planId];
      if (!existing) return s;
      const next = {
        ...s,
        joinRequests: {
          ...s.joinRequests,
          [planId]: { ...existing, status, updatedAt: new Date().toISOString() },
        },
      };
      persist(next);
      return next;
    });
  },

  sendOrganizerMessageLocal: (input) => {
    const nowIso = new Date().toISOString();
    const msg: LocalOrganizerMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      planId: input.planId,
      hostId: input.hostId,
      hostName: input.hostName,
      hostAvatar: input.hostAvatar ?? null,
      sender: 'me',
      text: input.text?.trim() || undefined,
      voiceUri: input.voiceUri ?? null,
      voiceDurationMs: input.voiceDurationMs ?? null,
      createdAt: nowIso,
      status: 'sent',
      read: true,
    };
    set((s) => {
      const prev = s.organizerMessages[input.planId] ?? [];
      // Keep canonical 1:1 Direct Conversation in sync so messaging a host from Plan Details
      // appears seamlessly under Inbox → Messages without creating duplicate threads or join requests!
      const pairKey = makeDirectPairKey('me', input.hostId);
      const existingDm = Object.values(s.directConversations).find((c) => c.pairKey === pairKey);
      const convId = existingDm?.id ?? `dm-${pairKey}`;
      const dmMeta: DirectConversationMeta = existingDm
        ? {
            ...existingDm,
            lastMessageText: msg.text || 'Voice message',
            lastMessageAt: nowIso,
            updatedAt: nowIso,
            archived: false,
          }
        : {
            id: convId,
            pairKey,
            otherUserId: input.hostId,
            otherUserName: input.hostName,
            otherUserAvatar: input.hostAvatar ?? null,
            otherUserCity: null,
            otherUserVerified: false,
            lastMessageText: msg.text || 'Voice message',
            lastMessageAt: nowIso,
            unreadCount: 0,
            lastReadAt: nowIso,
            muted: false,
            archived: false,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
      const dmMsg: DirectChatMessage = {
        id: msg.id,
        conversationId: convId,
        senderId: 'me',
        text: msg.text || 'Voice message',
        voiceUri: msg.voiceUri,
        voiceDurationMs: msg.voiceDurationMs,
        createdAt: nowIso,
        deliveryStatus: 'sent',
      };
      const next = {
        ...s,
        organizerMessages: {
          ...s.organizerMessages,
          [input.planId]: [...prev, msg],
        },
        directConversations: {
          ...s.directConversations,
          [convId]: dmMeta,
        },
        directMessages: {
          ...s.directMessages,
          [convId]: dedupeMessagesById([...(s.directMessages[convId] ?? []), dmMsg]),
        },
      };
      persist(next);
      return next;
    });
    return msg;
  },

  markOrganizerThreadRead: (planId) => {
    set((s) => {
      const prev = s.organizerMessages[planId];
      if (!prev) return s;
      const next = {
        ...s,
        organizerMessages: {
          ...s.organizerMessages,
          [planId]: prev.map((m) => ({ ...m, read: true })),
        },
      };
      persist(next);
      return next;
    });
  },

  blockHostLocal: (hostId) => {
    set((s) => {
      if (s.blockedHostIds.includes(hostId)) return s;
      const next = { ...s, blockedHostIds: [...s.blockedHostIds, hostId] };
      persist(next);
      return next;
    });
  },

  unblockHostLocal: (hostId) => {
    set((s) => {
      if (!s.blockedHostIds.includes(hostId)) return s;
      const next = { ...s, blockedHostIds: s.blockedHostIds.filter((id) => id !== hostId) };
      persist(next);
      return next;
    });
  },

  setDiscoverFilters: (discoverFilters) => {
    set((s) => {
      const next = { ...s, discoverFilters };
      persist(next);
      return next;
    });
  },

  resetDiscoverFilters: () => {
    set((s) => {
      const next = { ...s, discoverFilters: DEFAULT_DISCOVER_FILTERS };
      persist(next);
      return next;
    });
  },

  savePlanDraft: (draft) => {
    set((s) => {
      const next = { ...s, planDraft: draft };
      persist(next);
      return next;
    });
  },

  clearPlanDraft: () => {
    set((s) => {
      const next = { ...s, planDraft: null };
      persist(next);
      return next;
    });
  },

  publishCreatedPlan: (plan, privateAddress) => {
    const existing = get().createdPlans.some((p) => p.id === plan.id);
    if (existing) return false;
    const nowIso = new Date().toISOString();
    const cleanedAddr = privateAddress?.trim() || '';
    // Ensure public plan object never stores private residential address inside `address`
    const safePublicPlan: DemoPlan = {
      ...plan,
      address: plan.is_private_venue ? null : plan.address,
      is_user_created: true,
    };
    const welcomeMsg: LocalGroupChatMessage = {
      id: `gmsg-created-${safePublicPlan.id}`,
      planId: safePublicPlan.id,
      senderId: 'system',
      senderName: 'OUTSY',
      text: 'Your plan group is ready!',
      createdAt: nowIso,
      isSystem: true,
      systemEventType: 'created',
    };
    const notif: LocalNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Your plan is live!',
      body: `"${safePublicPlan.title}" is now visible in Discover for people in ${safePublicPlan.city}.`,
      created_at: nowIso,
      is_read: false,
      type: 'plan_published',
      planId: safePublicPlan.id,
    };
    set((s) => {
      const next = {
        ...s,
        createdPlans: [safePublicPlan, ...s.createdPlans],
        privateAddresses: cleanedAddr
          ? { ...s.privateAddresses, [safePublicPlan.id]: cleanedAddr }
          : s.privateAddresses,
        hostIncomingRequests: {
          ...s.hostIncomingRequests,
          [safePublicPlan.id]: s.hostIncomingRequests[safePublicPlan.id] ?? [],
        },
        groupChatsByPlan: {
          ...s.groupChatsByPlan,
          [safePublicPlan.id]: [welcomeMsg],
        },
        planGroupMetaByPlan: {
          ...s.planGroupMetaByPlan,
          [safePublicPlan.id]: {
            planId: safePublicPlan.id,
            unreadCount: 0,
            lastReadAt: nowIso,
            muted: false,
            archived: false,
            revokedUserIds: [],
          },
        },
        planNotifications: [notif, ...s.planNotifications].slice(0, 50),
        planDraft: null,
      };
      persist(next);
      return next;
    });
    return true;
  },

  editCreatedPlan: (planId, patch, privateAddress) => {
    const cur = get().createdPlans.find((p) => p.id === planId);
    if (!cur) return { ok: false, error: 'Plan not found.' };
    if (cur.status === 'cancelled') return { ok: false, error: 'Cancelled plans cannot be edited.' };

    const acceptedGuests = Math.max(0, cur.current_participants - 1);
    let nextMax = cur.max_participants;
    if (typeof patch.extraPeople === 'number') {
      const check = validateReducedCapacity(patch.extraPeople, acceptedGuests);
      if (!check.ok) return { ok: false, error: check.error };
      nextMax = check.maxParticipants;
    } else if (typeof patch.max_participants === 'number') {
      const check = validateReducedCapacity(patch.max_participants - 1, acceptedGuests);
      if (!check.ok) return { ok: false, error: check.error };
      nextMax = check.maxParticipants;
    }

    const { extraPeople: _omit, ...restPatch } = patch;
    const spotsLeft = Math.max(0, nextMax - cur.current_participants);
    const updated: DemoPlan = {
      ...cur,
      ...restPatch,
      max_participants: nextMax,
      available_spots: spotsLeft,
      status: spotsLeft === 0 ? 'closed' : 'open',
      display_status: spotsLeft === 0 ? 'full' : spotsLeft <= 2 ? 'almost_full' : 'active',
      address: (restPatch.is_private_venue ?? cur.is_private_venue) ? null : restPatch.address ?? cur.address,
    };

    const dateChanged = Boolean(restPatch.starts_at && restPatch.starts_at !== cur.starts_at);
    const locChanged = Boolean(
      (restPatch.area && restPatch.area !== cur.area) ||
        (restPatch.venue_name && restPatch.venue_name !== cur.venue_name)
    );
    const titleChanged = Boolean(restPatch.title && restPatch.title !== cur.title);
    const materialChanged = dateChanged || locChanged || titleChanged;

    const nowIso = new Date().toISOString();
    const sysText = dateChanged
      ? 'The plan date/time has been updated.'
      : locChanged
      ? 'The meeting location has been updated.'
      : titleChanged
      ? `The host updated the plan title to "${updated.title}".`
      : null;

    set((s) => {
      const prevMsgs = s.groupChatsByPlan[planId] ?? [];
      const nextMsgs = sysText
        ? [
            ...prevMsgs,
            {
              id: `gmsg-upd-${Date.now()}`,
              planId,
              senderId: 'system',
              senderName: 'OUTSY',
              text: sysText,
              createdAt: nowIso,
              isSystem: true,
              systemEventType: 'updated' as const,
            },
          ]
        : prevMsgs;
      const nextNotifs = materialChanged && acceptedGuests > 0
        ? [
            {
              id: `notif-${Date.now()}`,
              title: 'Plan details updated',
              body: `"${updated.title}" was updated. Accepted participants have been notified.`,
              created_at: nowIso,
              is_read: false,
              type: 'plan_updated' as const,
              planId,
            },
            ...s.planNotifications,
          ].slice(0, 50)
        : s.planNotifications;
      const nextPrivate =
        privateAddress !== undefined
          ? privateAddress?.trim()
            ? { ...s.privateAddresses, [planId]: privateAddress.trim() }
            : Object.fromEntries(Object.entries(s.privateAddresses).filter(([k]) => k !== planId))
          : s.privateAddresses;
      const next = {
        ...s,
        createdPlans: s.createdPlans.map((p) => (p.id === planId ? updated : p)),
        groupChatsByPlan: { ...s.groupChatsByPlan, [planId]: nextMsgs },
        privateAddresses: nextPrivate,
        planNotifications: nextNotifs,
      };
      persist(next);
      return next;
    });
    return { ok: true, plan: updated };
  },

  cancelCreatedPlan: (planId, reason) => {
    const cur = get().createdPlans.find((p) => p.id === planId);
    if (!cur) return;
    const nowIso = new Date().toISOString();
    set((s) => {
      const prevMsgs = s.groupChatsByPlan[planId] ?? [];
      const cancelSysId = `gmsg-cancel-${planId}`;
      const nextMsgs = prevMsgs.some((m) => m.id === cancelSysId)
        ? prevMsgs
        : [
            ...prevMsgs,
            {
              id: cancelSysId,
              planId,
              senderId: 'system',
              senderName: 'OUTSY',
              text: 'The host has cancelled this plan.',
              createdAt: nowIso,
              isSystem: true,
              systemEventType: 'cancelled' as const,
            },
          ];
      const next = {
        ...s,
        createdPlans: s.createdPlans.map((p) =>
          p.id === planId
            ? {
                ...p,
                status: 'cancelled' as const,
                display_status: 'cancelled' as const,
                available_spots: 0,
              }
            : p
        ),
        groupChatsByPlan: { ...s.groupChatsByPlan, [planId]: nextMsgs },
        planNotifications: [
          {
            id: `notif-${Date.now()}`,
            title: 'Plan cancelled',
            body: reason?.trim()
              ? `"${cur.title}" was cancelled: ${reason.trim()}. Participants & pending requests notified.`
              : `"${cur.title}" was cancelled and removed from Discover. Participants & pending requests notified.`,
            created_at: nowIso,
            is_read: false,
            type: 'plan_cancelled' as const,
            planId,
          },
          ...s.planNotifications,
        ].slice(0, 50),
      };
      persist(next);
      return next;
    });
  },

  addIncomingJoinRequest: (planId, input) => {
    const nowIso = new Date().toISOString();
    const req: HostIncomingRequest = {
      id: `hreq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      planId,
      requesterId: input.requesterId,
      requesterName: input.requesterName,
      requesterAge: input.requesterAge ?? null,
      requesterAvatar: input.requesterAvatar ?? null,
      requesterBio: input.requesterBio ?? null,
      requesterVerified: input.requesterVerified ?? false,
      message: input.message?.trim() || undefined,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const plan = get().createdPlans.find((p) => p.id === planId);
    set((s) => {
      const list = s.hostIncomingRequests[planId] ?? [];
      if (list.some((r) => r.requesterId === req.requesterId && r.status === 'pending')) return s;
      const next = {
        ...s,
        hostIncomingRequests: {
          ...s.hostIncomingRequests,
          [planId]: [req, ...list],
        },
        planNotifications: [
          {
            id: `notif-${Date.now()}-req`,
            title: 'New join request',
            body: `${req.requesterName.split(/\s+/)[0]} requested to join "${plan?.title ?? 'your plan'}".`,
            created_at: nowIso,
            is_read: false,
            type: 'join_request' as const,
            planId,
          },
          ...s.planNotifications,
        ].slice(0, 50),
      };
      persist(next);
      return next;
    });
    return req;
  },

  acceptIncomingRequest: (planId, requestId) => {
    const state = get();
    const plan = state.createdPlans.find((p) => p.id === planId);
    if (!plan) return { ok: false, error: 'Plan not found.' };
    if (plan.status === 'cancelled') return { ok: false, error: 'This plan has been cancelled.' };

    const list = state.hostIncomingRequests[planId] ?? [];
    const req = list.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Request not found.' };
    if (req.status === 'accepted') return { ok: true };

    // Atomic spot availability check — prevent overbooking
    const spots = calculatePlanSpots({
      maxParticipants: plan.max_participants,
      currentParticipants: plan.current_participants,
      pendingRequests: list.filter((r) => r.status === 'pending').length,
    });
    if (!spots.canAcceptOneMore) {
      return { ok: false, error: 'No spots left on this plan.' };
    }

    const nowIso = new Date().toISOString();
    const newCurrent = plan.current_participants + 1;
    const newLeft = Math.max(0, plan.max_participants - newCurrent);
    const alreadyMember = plan.participants_preview.some((p) => p.id === req.requesterId);
    const newParticipant: DemoParticipantPreview = {
      id: req.requesterId,
      full_name: req.requesterName,
      first_name: req.requesterName.split(/\s+/)[0],
      age: req.requesterAge ?? undefined,
      avatar_url: req.requesterAvatar ?? '',
      bio: req.requesterBio ?? undefined,
    };

    const updatedPlan: DemoPlan = {
      ...plan,
      current_participants: newCurrent,
      available_spots: newLeft,
      status: newLeft === 0 ? 'closed' : 'open',
      display_status: newLeft === 0 ? 'full' : newLeft <= 2 ? 'almost_full' : 'active',
      participants_preview: alreadyMember
        ? plan.participants_preview
        : [...plan.participants_preview, newParticipant],
    };

    const newSysMsgs: LocalGroupChatMessage[] = [
      {
        id: `gmsg-joined-${planId}-${req.requesterId}`,
        planId,
        senderId: 'system',
        senderName: 'OUTSY',
        text: `${newParticipant.first_name} has joined the group.`,
        createdAt: nowIso,
        isSystem: true,
        systemEventType: 'joined',
      },
      ...(newLeft === 0
        ? [
            {
              id: `gmsg-full-${planId}-${Date.now()}`,
              planId,
              senderId: 'system',
              senderName: 'OUTSY',
              text: 'This plan is now full.',
              createdAt: nowIso,
              isSystem: true,
              systemEventType: 'full' as const,
            },
          ]
        : []),
    ];

    set((s) => {
      const prevMeta = s.planGroupMetaByPlan[planId] ?? {
        planId,
        unreadCount: 0,
        lastReadAt: nowIso,
        muted: false,
        archived: false,
        revokedUserIds: [],
      };
      const next = {
        ...s,
        createdPlans: s.createdPlans.map((p) => (p.id === planId ? updatedPlan : p)),
        hostIncomingRequests: {
          ...s.hostIncomingRequests,
          [planId]: (s.hostIncomingRequests[planId] ?? []).map((r) =>
            r.id === requestId ? { ...r, status: 'accepted' as const, updatedAt: nowIso } : r
          ),
        },
        groupChatsByPlan: {
          ...s.groupChatsByPlan,
          [planId]: dedupeMessagesById([...(s.groupChatsByPlan[planId] ?? []), ...newSysMsgs]),
        },
        planGroupMetaByPlan: {
          ...s.planGroupMetaByPlan,
          [planId]: {
            ...prevMeta,
            revokedUserIds: prevMeta.revokedUserIds.filter((uid) => uid !== req.requesterId),
            unreadCount: prevMeta.unreadCount + 1,
          },
        },
        planNotifications: [
          {
            id: `notif-${Date.now()}-acc`,
            title: 'Participant accepted',
            body: `${newParticipant.first_name} joined "${plan.title}". Group chat is updated.`,
            created_at: nowIso,
            is_read: false,
            type: 'request_accepted' as const,
            planId,
          },
          ...s.planNotifications,
        ].slice(0, 50),
      };
      persist(next);
      return next;
    });
    return { ok: true };
  },

  declineIncomingRequest: (planId, requestId) => {
    const nowIso = new Date().toISOString();
    set((s) => {
      const next = {
        ...s,
        hostIncomingRequests: {
          ...s.hostIncomingRequests,
          [planId]: (s.hostIncomingRequests[planId] ?? []).map((r) =>
            r.id === requestId ? { ...r, status: 'declined' as const, updatedAt: nowIso } : r
          ),
        },
      };
      persist(next);
      return next;
    });
  },

  removeAcceptedParticipant: (planId, userId) => {
    const plan = get().createdPlans.find((p) => p.id === planId);
    if (!plan || userId === plan.host_id) return;
    const removed = plan.participants_preview.find((m) => m.id === userId);
    if (!removed) return;
    const nowIso = new Date().toISOString();
    const newCurrent = Math.max(1, plan.current_participants - 1);
    const newLeft = Math.max(0, plan.max_participants - newCurrent);
    set((s) => {
      const prevMeta = s.planGroupMetaByPlan[planId] ?? {
        planId,
        unreadCount: 0,
        lastReadAt: nowIso,
        muted: false,
        archived: false,
        revokedUserIds: [],
      };
      const sysMsg: LocalGroupChatMessage = {
        id: `gmsg-rem-${Date.now()}`,
        planId,
        senderId: 'system',
        senderName: 'OUTSY',
        text: `${removed.first_name} is no longer in this plan group.`,
        createdAt: nowIso,
        isSystem: true,
        systemEventType: 'removed',
      };
      const next = {
        ...s,
        createdPlans: s.createdPlans.map((p) =>
          p.id === planId
            ? {
                ...p,
                current_participants: newCurrent,
                available_spots: newLeft,
                status: (p.status === 'cancelled' ? 'cancelled' : 'open') as DemoPlan['status'],
                display_status: (p.status === 'cancelled'
                  ? 'cancelled'
                  : newLeft <= 2
                  ? 'almost_full'
                  : 'active') as DemoPlan['display_status'],
                participants_preview: p.participants_preview.filter((m) => m.id !== userId),
              }
            : p
        ),
        groupChatsByPlan: {
          ...s.groupChatsByPlan,
          [planId]: [...(s.groupChatsByPlan[planId] ?? []), sysMsg],
        },
        planGroupMetaByPlan: {
          ...s.planGroupMetaByPlan,
          [planId]: {
            ...prevMeta,
            revokedUserIds: Array.from(new Set([...prevMeta.revokedUserIds, userId])),
          },
        },
        hostIncomingRequests: {
          ...s.hostIncomingRequests,
          [planId]: (s.hostIncomingRequests[planId] ?? []).map((r) =>
            r.requesterId === userId ? { ...r, status: 'declined' as const, updatedAt: nowIso } : r
          ),
        },
      };
      persist(next);
      return next;
    });
  },

  addGroupChatMessage: (planId, senderName, text, senderId = 'me', senderAvatar = null) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const nowIso = new Date().toISOString();
    const msg: LocalGroupChatMessage = {
      id: `gmsg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      planId,
      senderId,
      senderName,
      senderAvatar,
      text: trimmed,
      createdAt: nowIso,
      deliveryStatus: 'sent',
    };
    set((s) => {
      const next = {
        ...s,
        groupChatsByPlan: {
          ...s.groupChatsByPlan,
          [planId]: dedupeMessagesById([...(s.groupChatsByPlan[planId] ?? []), msg]),
        },
      };
      persist(next);
      return next;
    });
  },

  markGroupRead: (planId) => {
    const nowIso = new Date().toISOString();
    set((s) => {
      const prev = s.planGroupMetaByPlan[planId];
      const next = {
        ...s,
        planGroupMetaByPlan: {
          ...s.planGroupMetaByPlan,
          [planId]: {
            planId,
            unreadCount: 0,
            lastReadAt: nowIso,
            muted: prev?.muted ?? false,
            archived: prev?.archived ?? false,
            revokedUserIds: prev?.revokedUserIds ?? [],
          },
        },
      };
      persist(next);
      return next;
    });
  },

  toggleGroupMute: (planId) => {
    const nowIso = new Date().toISOString();
    set((s) => {
      const prev = s.planGroupMetaByPlan[planId];
      const next = {
        ...s,
        planGroupMetaByPlan: {
          ...s.planGroupMetaByPlan,
          [planId]: {
            planId,
            unreadCount: prev?.unreadCount ?? 0,
            lastReadAt: prev?.lastReadAt ?? nowIso,
            muted: !(prev?.muted ?? false),
            archived: prev?.archived ?? false,
            revokedUserIds: prev?.revokedUserIds ?? [],
          },
        },
      };
      persist(next);
      return next;
    });
  },

  leavePlanGroup: (planId, userId, userName) => {
    const nowIso = new Date().toISOString();
    set((s) => {
      const prevMeta = s.planGroupMetaByPlan[planId] ?? {
        planId,
        unreadCount: 0,
        lastReadAt: nowIso,
        muted: false,
        archived: false,
        revokedUserIds: [],
      };
      const existingReq = s.joinRequests[planId];
      const sysMsg: LocalGroupChatMessage = {
        id: `gmsg-left-${Date.now()}`,
        planId,
        senderId: 'system',
        senderName: 'OUTSY',
        text: `${userName.split(/\s+/)[0]} left the group.`,
        createdAt: nowIso,
        isSystem: true,
        systemEventType: 'left',
      };
      const next = {
        ...s,
        planGroupMetaByPlan: {
          ...s.planGroupMetaByPlan,
          [planId]: {
            ...prevMeta,
            unreadCount: 0,
            revokedUserIds: Array.from(new Set([...prevMeta.revokedUserIds, userId])),
          },
        },
        joinRequests: existingReq
          ? {
              ...s.joinRequests,
              [planId]: { ...existingReq, status: 'withdrawn' as const, updatedAt: nowIso },
            }
          : s.joinRequests,
        groupChatsByPlan: {
          ...s.groupChatsByPlan,
          [planId]: [...(s.groupChatsByPlan[planId] ?? []), sysMsg],
        },
      };
      persist(next);
      return next;
    });
  },

  markAllPlanNotifsRead: () => {
    set((s) => {
      const next = {
        ...s,
        planNotifications: s.planNotifications.map((n) => ({ ...n, is_read: true })),
      };
      persist(next);
      return next;
    });
  },

  // ── Canonical Direct Messaging (strictly 1 conversation per user pair) ──────
  openOrCreateDirectConversation: (otherUser) => {
    if (get().blockedHostIds.includes(otherUser.id)) {
      return { ok: false, error: 'You have blocked this user. Unblock them to send a message.' };
    }
    const pairKey = makeDirectPairKey('me', otherUser.id);
    const existing = Object.values(get().directConversations).find((c) => c.pairKey === pairKey);
    if (existing) {
      return { ok: true, conversationId: existing.id };
    }
    const nowIso = new Date().toISOString();
    const convId = `dm-${pairKey}`;
    const meta: DirectConversationMeta = {
      id: convId,
      pairKey,
      otherUserId: otherUser.id,
      otherUserName: otherUser.name,
      otherUserAvatar: otherUser.avatar ?? null,
      otherUserCity: otherUser.city ?? null,
      otherUserVerified: Boolean(otherUser.verified),
      lastMessageText: '',
      lastMessageAt: nowIso,
      unreadCount: 0,
      lastReadAt: nowIso,
      muted: false,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    set((s) => {
      const next = {
        ...s,
        directConversations: { ...s.directConversations, [convId]: meta },
        directMessages: { ...s.directMessages, [convId]: s.directMessages[convId] ?? [] },
      };
      persist(next);
      return next;
    });
    return { ok: true, conversationId: convId };
  },

  sendDirectMessage: (conversationId, text, opts) => {
    const conv = get().directConversations[conversationId];
    if (!conv) return null;
    if (get().blockedHostIds.includes(conv.otherUserId)) return null;
    const trimmed = text.trim();
    if (!trimmed && !opts?.voiceUri) return null;
    const nowIso = new Date().toISOString();
    const msg: DirectChatMessage = {
      id: `dmsg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      conversationId,
      senderId: 'me',
      text: trimmed || 'Voice message',
      voiceUri: opts?.voiceUri ?? null,
      voiceDurationMs: opts?.voiceDurationMs ?? null,
      createdAt: nowIso,
      deliveryStatus: opts?.simulateOffline ? 'failed' : 'sent',
    };
    set((s) => {
      const next = {
        ...s,
        directConversations: {
          ...s.directConversations,
          [conversationId]: {
            ...conv,
            lastMessageText: msg.text,
            lastMessageAt: nowIso,
            updatedAt: nowIso,
            archived: false,
          },
        },
        directMessages: {
          ...s.directMessages,
          [conversationId]: dedupeMessagesById([...(s.directMessages[conversationId] ?? []), msg]),
        },
      };
      persist(next);
      return next;
    });
    return msg;
  },

  retryDirectMessage: (conversationId, messageId) => {
    set((s) => {
      const list = s.directMessages[conversationId] ?? [];
      const next = {
        ...s,
        directMessages: {
          ...s.directMessages,
          [conversationId]: list.map((m) =>
            m.id === messageId ? { ...m, deliveryStatus: 'sent' as const } : m
          ),
        },
      };
      persist(next);
      return next;
    });
  },

  markDirectRead: (conversationId) => {
    const conv = get().directConversations[conversationId];
    if (!conv) return;
    const nowIso = new Date().toISOString();
    set((s) => {
      const next = {
        ...s,
        directConversations: {
          ...s.directConversations,
          [conversationId]: { ...conv, unreadCount: 0, lastReadAt: nowIso },
        },
      };
      persist(next);
      return next;
    });
  },

  toggleDirectMute: (conversationId) => {
    const conv = get().directConversations[conversationId];
    if (!conv) return;
    set((s) => {
      const next = {
        ...s,
        directConversations: {
          ...s.directConversations,
          [conversationId]: { ...conv, muted: !conv.muted },
        },
      };
      persist(next);
      return next;
    });
  },

  toggleDirectArchive: (conversationId) => {
    const conv = get().directConversations[conversationId];
    if (!conv) return;
    set((s) => {
      const next = {
        ...s,
        directConversations: {
          ...s.directConversations,
          [conversationId]: { ...conv, archived: !conv.archived },
        },
      };
      persist(next);
      return next;
    });
  },

  clearDirectChat: (conversationId) => {
    const conv = get().directConversations[conversationId];
    if (!conv) return;
    set((s) => {
      const next = {
        ...s,
        directConversations: {
          ...s.directConversations,
          [conversationId]: { ...conv, lastMessageText: '', unreadCount: 0 },
        },
        directMessages: { ...s.directMessages, [conversationId]: [] },
      };
      persist(next);
      return next;
    });
  },

  deleteDirectMessageForMe: (conversationId, messageId) => {
    set((s) => {
      const list = s.directMessages[conversationId] ?? [];
      const next = {
        ...s,
        directMessages: {
          ...s.directMessages,
          [conversationId]: list.map((m) =>
            m.id === messageId ? { ...m, deletedForMe: true } : m
          ),
        },
      };
      persist(next);
      return next;
    });
  },

  receiveDirectMessage: (conversationId, senderId, text) => {
    const conv = get().directConversations[conversationId];
    if (!conv) return;
    const nowIso = new Date().toISOString();
    const msg: DirectChatMessage = {
      id: `dmsg-in-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      conversationId,
      senderId,
      text: text.trim(),
      createdAt: nowIso,
      deliveryStatus: 'delivered',
    };
    set((s) => {
      const next = {
        ...s,
        directConversations: {
          ...s.directConversations,
          [conversationId]: {
            ...conv,
            lastMessageText: msg.text,
            lastMessageAt: nowIso,
            updatedAt: nowIso,
            unreadCount: conv.unreadCount + 1,
          },
        },
        directMessages: {
          ...s.directMessages,
          [conversationId]: dedupeMessagesById([...(s.directMessages[conversationId] ?? []), msg]),
        },
        planNotifications: conv.muted
          ? s.planNotifications
          : [
              {
                id: `notif-dm-${Date.now()}`,
                title: conv.otherUserName.split(/\s+/)[0],
                body: msg.text,
                created_at: nowIso,
                is_read: false,
                type: 'system' as const,
              },
              ...s.planNotifications,
            ].slice(0, 50),
      };
      persist(next);
      return next;
    });
  },

  updateRichProfile: (patch) => {
    set((s) => {
      const next = {
        ...s,
        richProfile: {
          ...s.richProfile,
          ...patch,
          lifestyle: patch.lifestyle
            ? { ...s.richProfile.lifestyle, ...patch.lifestyle }
            : s.richProfile.lifestyle,
        },
      };
      persist(next);
      return next;
    });
  },

  addProfilePhoto: (uri, caption) => {
    const trimmed = uri.trim();
    if (!trimmed) return;
    set((s) => {
      const photo: ProfilePhotoItem = {
        id: `pphoto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        uri: trimmed,
        caption: caption?.trim() || undefined,
      };
      const next = {
        ...s,
        richProfile: {
          ...s.richProfile,
          photos: [...s.richProfile.photos, photo].slice(0, 6),
        },
      };
      persist(next);
      return next;
    });
  },

  removeProfilePhoto: (photoId) => {
    set((s) => {
      const next = {
        ...s,
        richProfile: {
          ...s.richProfile,
          photos: s.richProfile.photos.filter((p) => p.id !== photoId),
        },
      };
      persist(next);
      return next;
    });
  },

  setPrimaryProfilePhoto: (photoId) => {
    set((s) => {
      const target = s.richProfile.photos.find((p) => p.id === photoId);
      if (!target) return s;
      const rest = s.richProfile.photos.filter((p) => p.id !== photoId);
      const next = {
        ...s,
        richProfile: {
          ...s.richProfile,
          photos: [target, ...rest],
        },
      };
      persist(next);
      return next;
    });
  },

  moveProfilePhoto: (photoId, direction) => {
    set((s) => {
      const arr = [...s.richProfile.photos];
      const idx = arr.findIndex((p) => p.id === photoId);
      if (idx < 0) return s;
      const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= arr.length) return s;
      const [moved] = arr.splice(idx, 1);
      arr.splice(targetIdx, 0, moved);
      const next = {
        ...s,
        richProfile: { ...s.richProfile, photos: arr },
      };
      persist(next);
      return next;
    });
  },

  updateProfilePhotoCaption: (photoId, caption) => {
    set((s) => {
      const next = {
        ...s,
        richProfile: {
          ...s.richProfile,
          photos: s.richProfile.photos.map((p) =>
            p.id === photoId ? { ...p, caption: caption.trim() || undefined } : p
          ),
        },
      };
      persist(next);
      return next;
    });
  },

  upsertProfilePrompt: (input) => {
    const answer = input.answer.trim();
    if (!answer) return;
    set((s) => {
      const existingIdx = input.id
        ? s.richProfile.prompts.findIndex((p) => p.id === input.id)
        : s.richProfile.prompts.findIndex((p) => p.question === input.question);
      const nextPrompts = [...s.richProfile.prompts];
      if (existingIdx >= 0) {
        nextPrompts[existingIdx] = {
          ...nextPrompts[existingIdx],
          category: input.category,
          question: input.question,
          answer,
        };
      } else {
        if (nextPrompts.length >= 4) return s;
        nextPrompts.push({
          id: `prompt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category: input.category,
          question: input.question,
          answer,
        });
      }
      const next = {
        ...s,
        richProfile: { ...s.richProfile, prompts: nextPrompts },
      };
      persist(next);
      return next;
    });
  },

  deleteProfilePrompt: (promptId) => {
    set((s) => {
      const next = {
        ...s,
        richProfile: {
          ...s.richProfile,
          prompts: s.richProfile.prompts.filter((p) => p.id !== promptId),
        },
      };
      persist(next);
      return next;
    });
  },

  toggleFavouriteInterest: (interest) => {
    set((s) => {
      const cur = s.richProfile.favouriteInterests;
      const exists = cur.includes(interest);
      const nextFavs = exists ? cur.filter((x) => x !== interest) : cur.length < 5 ? [...cur, interest] : cur;
      const next = {
        ...s,
        richProfile: { ...s.richProfile, favouriteInterests: nextFavs },
      };
      persist(next);
      return next;
    });
  },

  updateProfileVisibility: (patch) => {
    set((s) => {
      const next = {
        ...s,
        profileVisibility: { ...s.profileVisibility, ...patch },
      };
      persist(next);
      return next;
    });
  },

  updateLocalNotifPrefs: (patch) => {
    set((s) => {
      const next = {
        ...s,
        localNotifPrefs: { ...s.localNotifPrefs, ...patch },
      };
      persist(next);
      return next;
    });
  },
}));
