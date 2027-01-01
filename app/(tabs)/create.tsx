import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, format, isSameDay, isWeekend, nextSaturday, startOfDay } from 'date-fns';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  Input,
  NumberStepper,
  Screen,
} from '../../src/components/ui';
import { DatePicker, TimePicker } from '../../src/components/DateTimeField';
import { API_BASE_URL, apiFetch, getAccessToken, isCustomBackendConfigured } from '../../src/lib/apiClient';
import { CityPicker } from '../../src/components/LocationPicker';
import { AgeRangeSlider } from '../../src/components/AgeRangeSlider';
import {
  CREATE_YOUR_OWN_CATEGORIES,
  EVENT_CATEGORIES,
  getCreateCategoryByKey,
  INR_BUDGET_OPTIONS,
  TICKET_ARRANGEMENT_OPTIONS,
  type CreatePlanCategoryDef,
  type TicketArrangement,
} from '../../src/data/createPlanCatalog';
import { DEMO_EVENTS, type DemoPlan } from '../../src/data/demoData';
import { fetchActivityCategories } from '../../src/services/profileService';
import { createPlan } from '../../src/services/planService';
import { fetchCityEvents } from '../../src/services/eventsService';
import { trackEvent } from '../../src/lib/analytics';
import { getPlanImageSource, resolveImageSource } from '../../src/lib/imageSource';
import { isPlanDateTimeInPast } from '../../src/lib/planMath';
import { sharePlan } from '../../src/lib/share';
import { isSupabaseConfigured, normalizeError, supabase } from '../../src/lib/supabase';
import { combineLocalDateTime, toLocalDateString } from '../../src/lib/validation';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { useOutseeStore, type CreatePlanDraft } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import {
  fontFamilies,
  LAUNCH_LOCALITIES,
  radius,
  shadows,
  spacing,
  typography,
} from '../../src/theme/tokens';

const STAGE_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'Choose your plan',
  2: 'Add plan details',
  3: "Who's joining?",
  4: 'Preview & publish',
};

const SUGGESTED_COVERS = [
  { key: 'local://plan-rooftop-dinner', label: 'Dinner' },
  { key: 'local://welcome-hero', label: 'House Party' },
  { key: 'local://plan-coffee-games', label: 'Cafe / Games' },
  { key: 'local://plan-indie-film', label: 'Movie' },
  { key: 'local://plan-concert', label: 'Music' },
  { key: 'local://plan-hike', label: 'Outdoors' },
  { key: 'local://all-set-hero', label: 'Travel' },
  { key: 'local://mode-social', label: 'Social' },
];

type EventDateFilter = 'any' | 'today' | 'tomorrow' | 'weekend' | 'custom';

function guessEventCategory(title: string, desc: string): string {
  const hay = `${title} ${desc}`.toLowerCase();
  if (hay.includes('film') || hay.includes('movie') || hay.includes('screening') || hay.includes('cinema')) return 'Movies';
  if (hay.includes('comedy') || hay.includes('stand-up') || hay.includes('standup')) return 'Comedy';
  if (hay.includes('concert') || hay.includes('vinyl') || hay.includes('music') || hay.includes('gig')) return 'Concerts';
  if (hay.includes('run') || hay.includes('sport') || hay.includes('match') || hay.includes('marathon')) return 'Sports';
  if (hay.includes('theatre') || hay.includes('play') || hay.includes('drama')) return 'Theatre';
  if (hay.includes('pottery') || hay.includes('art') || hay.includes('exhibition') || hay.includes('gallery')) return 'Exhibitions';
  if (hay.includes('festival') || hay.includes('fest')) return 'Festivals';
  return 'Other Events';
}

function getDefaultDraft(defaultCity: string): CreatePlanDraft {
  const tomorrow = addDays(new Date(), 1);
  return {
    stage: 1,
    path: null,
    categoryKey: null,
    customCategoryName: '',
    selectedEventId: null,
    selectedEventName: '',
    movieManual: {
      active: false,
      movieName: '',
      language: 'English',
      cinema: '',
      showtime: '19:15',
    },
    ticketArrangement: 'self',
    title: '',
    coverImageUri: null,
    dateStr: toLocalDateString(tomorrow),
    timeStr: '19:30',
    timePreset: 'evening',
    locationCity: defaultCity || 'Pune',
    locationArea: '',
    locationVenue: '',
    locationCoords: null,
    locationTbd: false,
    isPrivateVenue: false,
    privateAddress: '',
    description: '',
    extraPeople: 3,
    genderPreference: 'any',
    useCustomAge: false,
    minAge: 21,
    maxAge: 35,
    budgetOption: '500-1000',
    customBudget: '',
    categoryDetails: {},
    dressCode: '',
    thingsToBring: '',
    specialInstructions: '',
    additionalNotes: '',
    updatedAt: new Date().toISOString(),
  };
}

export default function CreatePlanScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  const params = useLocalSearchParams<{
    prefill?: string;
    eventId?: string;
    title?: string;
    venueName?: string;
    area?: string;
    city?: string;
    date?: string;
  }>();

  const { user, profile, location } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const outsee = useOutseeStore();

  const defaultCity = outsee.city || location.city || profile?.city || 'Pune';
  const hostDisplayName =
    profile?.full_name || outsee.fullName || (demoEnabled ? 'You' : 'OUTSY Member');
  const hostFirstName = hostDisplayName.split(/\s+/)[0] || 'You';
  const hostAvatar = profile?.avatar_url ?? null;

  const [form, setForm] = useState<CreatePlanDraft>(() => getDefaultDraft(defaultCity));
  const [subView, setSubView] = useState<'main' | 'events' | 'categories' | 'movie_manual' | 'success'>('main');
  const [showResumeBanner, setShowResumeBanner] = useState(false);
  const [prefsExpanded, setPrefsExpanded] = useState(false);
  const [moreDetailsExpanded, setMoreDetailsExpanded] = useState(false);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [showCoverChoices, setShowCoverChoices] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [publishedPlan, setPublishedPlan] = useState<DemoPlan | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  // Flow A — Find an Event filters
  const [eventQuery, setEventQuery] = useState('');
  const [eventCatFilter, setEventCatFilter] = useState<string>('All');
  const [eventDateFilter, setEventDateFilter] = useState<EventDateFilter>('any');
  const [eventCustomDate, setEventCustomDate] = useState('');

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchActivityCategories,
    enabled: isSupabaseConfigured && !demoEnabled,
  });

  const liveEventsQuery = useQuery({
    queryKey: ['city-events', form.locationCity],
    queryFn: () => fetchCityEvents(form.locationCity),
    enabled: isSupabaseConfigured && !demoEnabled && subView === 'events',
  });

  // Offer to resume unfinished draft on initial mount
  useEffect(() => {
    trackEvent('create_plan_started');
    if (params.title || params.eventId) {
      const next = getDefaultDraft(params.city || defaultCity);
      if (params.title) next.title = params.title;
      if (params.venueName) next.locationVenue = params.venueName;
      if (params.area) next.locationArea = params.area;
      if (params.date) next.dateStr = params.date;
      if (params.eventId) next.selectedEventId = params.eventId;
      next.path = params.eventId ? 'event' : 'custom';
      next.stage = 2;
      setForm(next);
      return;
    }
    const existing = useOutseeStore.getState().planDraft;
    if (existing && (existing.title || existing.categoryKey || existing.selectedEventId || existing.stage > 1)) {
      setShowResumeBanner(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-save draft whenever form evolves (skip before user interacts or after success)
  useEffect(() => {
    if (subView === 'success') return;
    if (
      form.stage === 1 &&
      !form.path &&
      !form.categoryKey &&
      !form.title &&
      !form.selectedEventId
    ) {
      return;
    }
    const timer = setTimeout(() => {
      outsee.savePlanDraft({ ...form, updatedAt: new Date().toISOString() });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, subView]);

  const updateForm = (patch: Partial<CreatePlanDraft>) => {
    setError(null);
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const selectedCategoryDef: CreatePlanCategoryDef = useMemo(
    () => getCreateCategoryByKey(form.categoryKey),
    [form.categoryKey]
  );

  const displayCategoryName =
    form.path === 'event'
      ? form.movieManual.active
        ? 'Movies'
        : 'Events'
      : form.categoryKey === 'other' && form.customCategoryName.trim()
      ? form.customCategoryName.trim()
      : selectedCategoryDef.name;

  const datePresets = useMemo(() => {
    const now = new Date();
    return [
      { label: 'Today', value: toLocalDateString(now) },
      { label: 'Tomorrow', value: toLocalDateString(addDays(now, 1)) },
      { label: 'This Weekend', value: toLocalDateString(isWeekend(now) ? now : nextSaturday(now)) },
    ];
  }, []);

  const resolvedBudget = useMemo(() => {
    if (form.budgetOption === 'undecided') {
      return { minor: 0, label: null as string | null };
    }
    if (form.budgetOption === 'custom') {
      const n = Number(form.customBudget.replace(/[^0-9]/g, ''));
      if (!n || Number.isNaN(n)) return { minor: 0, label: null as string | null };
      return { minor: n * 100, label: `₹${n.toLocaleString('en-IN')} per person` };
    }
    const hit = INR_BUDGET_OPTIONS.find((b) => b.key === form.budgetOption);
    return { minor: hit?.minor ?? 0, label: hit?.rangeLabel ?? null };
  }, [form.budgetOption, form.customBudget]);

  const filteredEvents = useMemo(() => {
    const liveEvents =
      liveEventsQuery.data && liveEventsQuery.data.available ? liveEventsQuery.data.events : [];
    const source = demoEnabled
      ? DEMO_EVENTS.map((ev) => ({
          id: ev.id,
          title: ev.title,
          description: ev.description ?? '',
          startsAt: ev.starts_at,
          venueName: ev.venue_name ?? '',
          area: ev.area ?? ev.city ?? '',
          city: ev.city ?? 'Pune',
          imageUrl: ev.image_url ?? 'local://plan-concert',
          priceLabel: ev.price_label ?? null,
          category: guessEventCategory(ev.title, ev.description ?? ''),
          distanceKm: null as number | null,
          verified: false,
        }))
      : liveEvents.map((ev) => ({
          id: ev.id,
          title: ev.title,
          description: ev.description ?? '',
          startsAt: ev.startDateLabel || ev.when || new Date().toISOString(),
          venueName: ev.venueName ?? '',
          area: ev.address || form.locationCity || '',
          city: form.locationCity || 'Pune',
          imageUrl: ev.thumbnail ?? 'local://plan-concert',
          priceLabel: ev.tickets?.[0]?.source ?? null,
          category: guessEventCategory(ev.title, ev.description ?? ''),
          distanceKm: null as number | null,
          verified: true,
        }));

    return source.filter((ev) => {
      if (eventCatFilter !== 'All' && ev.category !== eventCatFilter) return false;
      if (eventQuery.trim()) {
        const hay = `${ev.title} ${ev.venueName} ${ev.area} ${ev.description} ${ev.category}`.toLowerCase();
        if (!hay.includes(eventQuery.trim().toLowerCase())) return false;
      }
      if (eventDateFilter !== 'any') {
        const d = new Date(ev.startsAt);
        if (Number.isNaN(d.getTime())) return true;
        const now = startOfDay(new Date());
        if (eventDateFilter === 'today' && !isSameDay(d, now)) return false;
        if (eventDateFilter === 'tomorrow' && !isSameDay(d, addDays(now, 1))) return false;
        if (eventDateFilter === 'weekend' && !isWeekend(d)) return false;
        if (eventDateFilter === 'custom' && eventCustomDate) {
          if (toLocalDateString(d) !== eventCustomDate) return false;
        }
      }
      return true;
    });
  }, [demoEnabled, liveEventsQuery.data, form.locationCity, eventCatFilter, eventQuery, eventDateFilter, eventCustomDate]);

  const handleResumeDraft = () => {
    const d = outsee.planDraft;
    if (!d) return;
    setForm(d);
    if (d.stage === 1 && d.path === 'event') setSubView('events');
    else if (d.stage === 1 && d.path === 'custom') setSubView('categories');
    else setSubView('main');
    setShowResumeBanner(false);
    trackEvent('create_plan_draft_resumed', { stage: d.stage, path: d.path ?? 'none' });
  };

  const handleStartFresh = () => {
    outsee.clearPlanDraft();
    setForm(getDefaultDraft(defaultCity));
    setSubView('main');
    setShowResumeBanner(false);
    setPublishedPlan(null);
    setError(null);
  };

  const handlePickGalleryCover = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 10],
        quality: 0.8,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        updateForm({ coverImageUri: res.assets[0].uri });
        setShowCoverChoices(false);
      }
    } catch {
      setError('Could not open photo library. You can keep one of the suggested photos.');
    }
  };

  const handleSelectCustomCategory = (cat: CreatePlanCategoryDef) => {
    trackEvent('create_plan_category_selected', { category: cat.key });
    updateForm({
      path: 'custom',
      categoryKey: cat.key,
      title: cat.suggestedTitle,
      coverImageUri: cat.imageKey,
      extraPeople: cat.defaultExtraPeople,
      isPrivateVenue: Boolean(cat.defaultPrivateVenue),
      selectedEventId: null,
      selectedEventName: '',
      movieManual: { ...form.movieManual, active: false },
      stage: 2,
    });
    setSubView('main');
  };

  const handleSelectEvent = (ev: (typeof filteredEvents)[number]) => {
    trackEvent('event_selected', { eventId: ev.id, category: ev.category });
    const dt = new Date(ev.startsAt);
    updateForm({
      path: 'event',
      categoryKey: ev.category.toLowerCase().includes('movie') ? 'movie-night' : 'music',
      selectedEventId: ev.id,
      selectedEventName: ev.title,
      title: ev.title,
      coverImageUri: ev.imageUrl,
      dateStr: toLocalDateString(dt),
      timeStr: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
      timePreset: 'custom',
      locationCity: ev.city || form.locationCity,
      locationArea: ev.area || ev.venueName,
      locationVenue: ev.venueName,
      locationTbd: false,
      isPrivateVenue: false,
      description: ev.description,
      movieManual: { ...form.movieManual, active: false },
      ticketArrangement: 'self',
      stage: 3, // Automatically populated → proceed directly to Who's Joining!
    });
    setSubView('main');
  };

  const handleContinueMovieManual = () => {
    if (!form.movieManual.movieName.trim()) {
      setError('Enter the movie name to continue.');
      return;
    }
    if (!form.movieManual.cinema.trim()) {
      setError('Enter the cinema or screening area.');
      return;
    }
    updateForm({
      path: 'event',
      categoryKey: 'movie-night',
      title: `${form.movieManual.movieName.trim()} — Movie Night`,
      coverImageUri: 'local://plan-indie-film',
      locationVenue: form.movieManual.cinema.trim(),
      locationArea: form.movieManual.cinema.trim(),
      timeStr: form.movieManual.showtime || '19:15',
      movieManual: { ...form.movieManual, active: true },
      stage: 3,
    });
    setSubView('main');
  };

  const validateStage2 = (): boolean => {
    if (!form.title.trim()) {
      setError('Give your plan a clear title.');
      return false;
    }
    if (form.categoryKey === 'other' && !form.customCategoryName.trim()) {
      setError('Tell us what activity you are planning.');
      return false;
    }
    if (!form.dateStr || !form.timeStr || isPlanDateTimeInPast(form.dateStr, form.timeStr)) {
      setError('Choose a future date and time so people can join.');
      return false;
    }
    if (!form.locationArea.trim() && !form.locationVenue.trim()) {
      setError(
        form.locationTbd
          ? 'Add an approximate area or locality so nearby people can discover this plan.'
          : 'Add a venue or locality where the plan is happening.'
      );
      return false;
    }
    if (form.isPrivateVenue && !form.locationArea.trim()) {
      setError('Add a public locality (e.g. Koregaon Park) to protect your exact address.');
      return false;
    }
    return true;
  };

  const validateStage3 = (): boolean => {
    if (form.extraPeople < 1) {
      setError('Choose at least 1 additional person you are looking for.');
      return false;
    }
    if (form.useCustomAge) {
      if (form.minAge < 18) {
        setError('OUTSY plans require participants to be at least 18 years old.');
        return false;
      }
      if (form.maxAge < form.minAge) {
        setError('Maximum age must be equal to or greater than minimum age.');
        return false;
      }
    }
    return true;
  };

  const handlePublish = async () => {
    if (submitLockRef.current || submitting) return;
    if (!validateStage2() || !validateStage3()) return;

    const startDt = combineLocalDateTime(form.dateStr, form.timeStr);
    if (!startDt || startDt.getTime() < Date.now() - 60_000) {
      setError('Please pick a valid future date and time.');
      updateForm({ stage: 2 });
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const publicArea = form.locationArea.trim() || form.locationVenue.trim() || form.locationCity;
      const publicVenue = form.locationTbd
        ? `${publicArea} (TBD)`
        : form.isPrivateVenue
        ? publicArea
        : form.locationVenue.trim() || publicArea;
      const maxParticipants = Math.max(2, form.extraPeople + 1);
      const coverUri = form.coverImageUri || selectedCategoryDef.imageKey;
      const cleanExtraDetails: Record<string, string> = {};
      Object.entries(form.categoryDetails).forEach(([k, v]) => {
        if (v && v.trim()) cleanExtraDetails[k] = v.trim();
      });

      const localId = `user-plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const canonicalPlan: DemoPlan = {
        id: localId,
        title: form.title.trim(),
        short_description:
          form.description.trim().slice(0, 120) ||
          `Join ${hostFirstName} for ${form.title.trim()} in ${publicArea}.`,
        description:
          form.description.trim() ||
          `Hosted by ${hostFirstName} in ${publicArea}. Save it or request to join to coordinate with the group.`,
        category_id: `cat-${selectedCategoryDef.slug}`,
        category_name: displayCategoryName,
        category_slug: selectedCategoryDef.slug,
        category_color: '#DCE6D9',
        category_icon: 'compass-outline',
        visibility: 'public',
        created_at: new Date().toISOString(),
        host_id: user?.id ?? 'me',
        host_name: hostDisplayName,
        host_age: profile?.birth_year ? new Date().getFullYear() - profile.birth_year : undefined,
        host_bio: profile?.bio ?? 'Hosting plans and bringing good people together on OUTSY.',
        host_plans_count: outsee.createdPlans.length + 1,
        host_avatar_url: hostAvatar,
        host_phone_verified: Boolean(profile?.phone_verified ?? true),
        host_identity_verified: Boolean(profile?.identity_verified ?? false),
        starts_at: startDt.toISOString(),
        ends_at: null,
        venue_name: publicVenue,
        area: publicArea,
        // NEVER store private residential address inside the public plan object!
        address: form.isPrivateVenue ? null : form.locationTbd ? null : `${publicVenue}, ${form.locationCity}`,
        meeting_point: form.isPrivateVenue
          ? 'Exact address shared only after acceptance'
          : form.locationTbd
          ? 'Exact spot shared in group chat'
          : null,
        city: form.locationCity,
        latitude: form.locationCoords?.latitude ?? outsee.coords?.latitude ?? 18.5362,
        longitude: form.locationCoords?.longitude ?? outsee.coords?.longitude ?? 73.8939,
        cover_image_url: coverUri,
        gallery_urls: [coverUri],
        estimated_budget_minor: resolvedBudget.minor,
        budget_range_label: resolvedBudget.label,
        currency: profile?.currency ?? 'INR',
        max_participants: maxParticipants,
        current_participants: 1, // Host only! Additional spots = max_participants - 1
        available_spots: maxParticipants - 1,
        gender_preference: form.genderPreference,
        preferred_group_size: maxParticipants === 2 ? 'individual' : 'small_group',
        join_mode: 'approval',
        status: 'open',
        display_status: maxParticipants - 1 <= 2 ? 'almost_full' : 'active',
        distance_km: 1.5,
        verified_only: false,
        min_age: form.useCustomAge ? form.minAge : 18,
        max_age: form.useCustomAge ? form.maxAge : null,
        additional_notes: {
          dress_code: form.dressCode.trim() || undefined,
          things_to_bring: form.thingsToBring.trim() || undefined,
          special_instructions: form.specialInstructions.trim() || undefined,
          requirements: form.additionalNotes.trim() || undefined,
        },
        vibe_tags: [displayCategoryName, form.isPrivateVenue ? 'Private Locality' : 'Open Plan'],
        participants_preview: [
          {
            id: user?.id ?? 'me',
            full_name: hostDisplayName,
            first_name: hostFirstName,
            avatar_url: hostAvatar || '',
          },
        ],
        is_user_created: true,
        host_mode: outsee.selectedMode,
        location_tbd: form.locationTbd,
        is_private_venue: form.isPrivateVenue,
        ticket_arrangement: form.path === 'event' ? form.ticketArrangement : undefined,
        manual_event_unverified: form.movieManual.active,
        event_details:
          form.path === 'event'
            ? {
                event_id: form.selectedEventId ?? undefined,
                event_name: form.selectedEventName || form.title.trim(),
                movie_name: form.movieManual.active ? form.movieManual.movieName.trim() : undefined,
                language: form.movieManual.active ? form.movieManual.language.trim() : undefined,
                cinema: form.movieManual.active ? form.movieManual.cinema.trim() : undefined,
                showtime: form.movieManual.active ? form.movieManual.showtime : undefined,
                venue: publicVenue,
                ticket_arrangement: form.ticketArrangement,
                unverified: form.movieManual.active,
              }
            : undefined,
        category_details: Object.keys(cleanExtraDetails).length > 0 ? cleanExtraDetails : undefined,
      };

      // If connected to live Supabase AND signed in (and not in preview mode), persist to backend too
      if (isSupabaseConfigured && user && !demoEnabled) {
        const matchedCat = (categoriesQuery.data ?? []).find(
          (c) => c.slug.toLowerCase() === selectedCategoryDef.slug.toLowerCase()
        ) ?? categoriesQuery.data?.[0];
        if (!matchedCat) throw new Error('Activity categories are still loading. Please try again.');
        const created = await createPlan({
          category_id: matchedCat.id,
          title: canonicalPlan.title,
          description: canonicalPlan.description,
          starts_at: canonicalPlan.starts_at,
          venue_name: canonicalPlan.venue_name,
          address: form.isPrivateVenue ? form.privateAddress.trim() || null : canonicalPlan.address,
          meeting_point: canonicalPlan.meeting_point,
          city: canonicalPlan.city,
          latitude: canonicalPlan.latitude,
          longitude: canonicalPlan.longitude,
          estimated_budget_minor: canonicalPlan.estimated_budget_minor,
          currency: canonicalPlan.currency,
          max_participants: canonicalPlan.max_participants,
          min_age: canonicalPlan.min_age,
          max_age: canonicalPlan.max_age,
          gender_preference: canonicalPlan.gender_preference,
          preferred_group_size: canonicalPlan.preferred_group_size,
          visibility: 'public',
          join_mode: 'approval',
          joining_rules: form.specialInstructions.trim() || null,
          verified_only: false,
          is_public_place: !form.isPrivateVenue,
          status: 'open',
        });
        canonicalPlan.id = created.id;
        if (form.coverImageUri && !form.coverImageUri.startsWith('local://')) {
          try {
            const resp = await fetch(form.coverImageUri);
            const blob = await resp.blob();
            if (isCustomBackendConfigured) {
              const mime = blob.type || 'image/jpeg';
              const ext = mime === 'image/png' ? 'png' : 'jpg';
              const signed = await apiFetch<{ mode: 's3' | 'local'; uploadUrl: string; publicUrl: string }>(
                '/api/media/signed-url',
                {
                  method: 'POST',
                  body: JSON.stringify({ folder: 'plans', contentType: mime, ext }),
                }
              );
              const targetUrl = signed.uploadUrl.startsWith('/') ? `${API_BASE_URL}${signed.uploadUrl}` : signed.uploadUrl;
              const token = signed.mode === 'local' ? await getAccessToken() : null;
              await fetch(targetUrl, {
                method: 'PUT',
                headers: {
                  'Content-Type': mime,
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: blob,
              });
              canonicalPlan.cover_image_url = signed.publicUrl.startsWith('/')
                ? `${API_BASE_URL}${signed.publicUrl}`
                : signed.publicUrl;
            } else {
              const path = `${user.id}/plan-${created.id}-${Date.now()}.jpg`;
              const { error: upErr } = await supabase.storage
                .from('avatars')
                .upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
              if (!upErr) {
                const pub = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
                await supabase.from('plans').update({ cover_image_url: pub }).eq('id', created.id);
                canonicalPlan.cover_image_url = pub;
              }
            }
          } catch {
            // Keep default category photo safely
          }
        }
        queryClient.invalidateQueries({ queryKey: ['explore-plans'] });
        queryClient.invalidateQueries({ queryKey: ['my-plans', user.id] });
      }

      // Publish into canonical shared OUTSY state so Discover, Interested, My Plans, Manage & Inbox update immediately
      outsee.publishCreatedPlan(
        canonicalPlan,
        form.isPrivateVenue ? form.privateAddress.trim() || null : null
      );
      trackEvent('create_plan_published', {
        planId: canonicalPlan.id,
        category: selectedCategoryDef.key,
        path: form.path ?? 'custom',
        isPrivateVenue: form.isPrivateVenue,
        spots: canonicalPlan.available_spots ?? 0,
      });

      setPublishedPlan(canonicalPlan);
      setSubView('success');
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  const handleSharePublished = async () => {
    if (!publishedPlan) return;
    trackEvent('plan_shared', { planId: publishedPlan.id });
    const res = await sharePlan({
      id: publishedPlan.id,
      title: publishedPlan.title,
      city: publishedPlan.city,
      venue_name: publishedPlan.area || publishedPlan.venue_name,
      starts_at: publishedPlan.starts_at,
    });
    setShareNote(res === 'copied' ? 'Plan link copied to clipboard!' : res === 'shared' ? 'Shared!' : 'Link ready to copy from Plan Details.');
    setTimeout(() => setShareNote(null), 2600);
  };

  const handleBack = () => {
    setError(null);
    if (subView === 'movie_manual') {
      setSubView('events');
      return;
    }
    if (subView === 'events' || subView === 'categories') {
      setSubView('main');
      return;
    }
    if (form.stage === 4) updateForm({ stage: 3 });
    else if (form.stage === 3) {
      updateForm({ stage: form.path === 'event' && !form.movieManual.active ? 1 : 2 });
      if (form.path === 'event' && !form.movieManual.active) setSubView('events');
    } else if (form.stage === 2) {
      updateForm({ stage: 1 });
      setSubView('categories');
    } else {
      router.canGoBack() ? router.back() : router.replace('/(tabs)/explore');
    }
  };

  const localities = LAUNCH_LOCALITIES[form.locationCity] ?? [];
  const formattedPreviewDate = (() => {
    const dt = combineLocalDateTime(form.dateStr, form.timeStr);
    return dt ? format(dt, 'EEE, d MMM · h:mm a') : `${form.dateStr} · ${form.timeStr}`;
  })();
  const publicPreviewArea = form.isPrivateVenue
    ? form.locationArea.trim() || form.locationCity
    : form.locationVenue.trim() &&
      form.locationArea.trim() &&
      form.locationVenue.trim().toLowerCase() !== form.locationArea.trim().toLowerCase()
    ? `${form.locationVenue.trim()}, ${form.locationArea.trim()}`
    : form.locationVenue.trim() || form.locationArea.trim() || form.locationCity;
  const effectiveCoverSource = getPlanImageSource({
    cover_image_url: form.coverImageUri || selectedCategoryDef.imageKey,
    category_slug: selectedCategoryDef.slug,
    category_name: displayCategoryName,
    title: form.title,
  });

  // ── SUCCESS SCREEN ──────────────────────────────────────────────────────────
  if (subView === 'success' && publishedPlan) {
    return (
      <Screen scroll maxWidth={600} contentContainerStyle={[styles.container, { paddingTop: spacing.xxl }]}>
        <View style={styles.successHeader}>
          <View style={[styles.successBadge, { backgroundColor: theme.sage }]}>
            <Ionicons name="checkmark" size={38} color={theme.success} />
          </View>
          <Text style={[typography.display, { color: theme.text, textAlign: 'center' }]}>
            Your plan is live!
          </Text>
          <Text style={[typography.body, { color: theme.textMuted, textAlign: 'center' }]}>
            Now let&apos;s find your people.
          </Text>
        </View>

        <Card style={styles.successCard}>
          <Image
            source={getPlanImageSource({
              cover_image_url: publishedPlan.cover_image_url,
              category_slug: publishedPlan.category_slug,
              category_name: publishedPlan.category_name,
              title: publishedPlan.title,
            })}
            style={styles.successCover}
            resizeMode="cover"
          />
          <View style={{ padding: spacing.lg, gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Badge label={publishedPlan.category_name} tone="accent" />
              <Badge
                label={`${publishedPlan.available_spots ?? 0} spot${(publishedPlan.available_spots ?? 0) === 1 ? '' : 's'} open`}
                tone="success"
              />
              {publishedPlan.is_private_venue ? (
                <Badge label="Exact address hidden" tone="neutral" icon="lock-closed-outline" />
              ) : null}
            </View>
            <Text style={[typography.h1, { color: theme.text }]}>{publishedPlan.title}</Text>
            <View style={styles.metaRow}>
              <Ionicons name="calendar-outline" size={15} color={theme.textMuted} />
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                {format(new Date(publishedPlan.starts_at), 'EEEE, d MMM · h:mm a')}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={15} color={theme.textMuted} />
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                {publishedPlan.area}, {publishedPlan.city}
              </Text>
            </View>
          </View>
        </Card>

        {shareNote ? (
          <View style={[styles.infoBanner, { backgroundColor: theme.sage }]}>
            <Ionicons name="checkmark-circle" size={16} color={theme.success} />
            <Text style={[typography.captionStrong, { color: theme.text }]}>{shareNote}</Text>
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <Button
            title="View My Plan"
            size="lg"
            onPress={() => {
              const id = publishedPlan.id;
              handleStartFresh();
              router.replace(`/plans/${id}/manage` as never);
            }}
          />
          <Button
            title="Share Plan"
            variant="outline"
            size="lg"
            icon="share-outline"
            onPress={handleSharePublished}
          />
          <Button
            title="See it in Discover"
            variant="ghost"
            onPress={() => {
              handleStartFresh();
              router.replace('/(tabs)/explore');
            }}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll maxWidth={780} contentContainerStyle={styles.container}>
      {/* Top Bar + Editorial Progress Indicator */}
      <View style={{ gap: spacing.sm }}>
        <View style={styles.topBar}>
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={[styles.circleBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="arrow-back" size={18} color={theme.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[typography.micro, { color: theme.coral }]}>
              {`0${form.stage} / 04  ·  ${STAGE_LABELS[form.stage].toUpperCase()}`}
            </Text>
          </View>
          {form.stage > 1 || subView !== 'main' ? (
            <Pressable onPress={handleStartFresh} hitSlop={8}>
              <Text style={[typography.captionStrong, { color: theme.textMuted }]}>Reset</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.progressBars}>
          {([1, 2, 3, 4] as const).map((s) => (
            <View
              key={s}
              style={[
                styles.progressSeg,
                {
                  backgroundColor: s <= form.stage ? theme.primary : theme.borderStrong,
                  opacity: s < form.stage ? 0.55 : 1,
                },
              ]}
            />
          ))}
        </View>
      </View>

      {/* Resumable Draft Prompt */}
      {showResumeBanner ? (
        <Card
          style={[
            styles.resumeCard,
            {
              backgroundColor: theme.blush,
              borderColor: theme.mode === 'dark' ? 'rgba(216, 169, 167, 0.35)' : theme.mutedRose,
            },
          ]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.bodyStrong, { color: theme.text }]}>
              Resume unfinished draft?
            </Text>
            <Text style={[typography.caption, { color: theme.textSecondary }]} numberOfLines={1}>
              {outsee.planDraft?.title || 'Your saved plan progress'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Start fresh" variant="outline" size="sm" onPress={handleStartFresh} />
            <Button title="Resume" size="sm" onPress={handleResumeDraft} />
          </View>
        </Card>
      ) : null}

      {/* ── STAGE 1A: CHOOSE YOUR PLAN (2 Large Image Cards) ─────────────────── */}
      {form.stage === 1 && subView === 'main' ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: 4 }}>
            <Text style={[typography.display, { color: theme.text }]}>So, what&apos;s the plan?</Text>
            <Text style={[typography.body, { color: theme.textMuted }]}>
              Find something happening around you or create your own plan.
            </Text>
          </View>

          <View style={[styles.twoCardGrid, isWide && { flexDirection: 'row' }]}>
            <Pressable
              onPress={() => {
                trackEvent('create_plan_path_selected', { path: 'event' });
                updateForm({ path: 'event' });
                setSubView('events');
              }}
              accessibilityRole="button"
              accessibilityLabel="Find an Event"
              style={({ pressed }) => [
                styles.heroChoiceCard,
                { opacity: pressed ? 0.94 : 1, flex: isWide ? 1 : undefined },
                shadows.elevated,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              <Image
                source={resolveImageSource('local://plan-concert')}
                style={styles.absFillImg}
                resizeMode="cover"
              />
              <View style={styles.heroScrim} />
              <View style={styles.heroChoiceText}>
                <View style={styles.choiceChip}>
                  <Ionicons name="ticket-outline" size={14} color="#FAF6F1" />
                  <Text style={styles.choiceChipText}>Movies · Concerts · Comedy</Text>
                </View>
                <Text style={styles.heroChoiceTitle}>Find an Event</Text>
                <Text style={styles.heroChoiceDesc}>
                  Discover something happening around you.
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => {
                trackEvent('create_plan_path_selected', { path: 'custom' });
                updateForm({ path: 'custom' });
                setSubView('categories');
              }}
              accessibilityRole="button"
              accessibilityLabel="Create Your Own"
              style={({ pressed }) => [
                styles.heroChoiceCard,
                { opacity: pressed ? 0.94 : 1, flex: isWide ? 1 : undefined },
                shadows.elevated,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              <Image
                source={resolveImageSource('local://plan-rooftop-dinner')}
                style={styles.absFillImg}
                resizeMode="cover"
              />
              <View style={styles.heroScrim} />
              <View style={styles.heroChoiceText}>
                <View style={styles.choiceChip}>
                  <Ionicons name="sparkles-outline" size={14} color="#FAF6F1" />
                  <Text style={styles.choiceChipText}>Dinner · House Party · Trips</Text>
                </View>
                <Text style={styles.heroChoiceTitle}>Create Your Own</Text>
                <Text style={styles.heroChoiceDesc}>
                  Have an idea? Bring people together.
                </Text>
              </View>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* ── FLOW A: FIND AN EVENT ────────────────────────────────────────────── */}
      {form.stage === 1 && subView === 'events' ? (
        <View style={{ gap: spacing.md }}>
          <View style={{ gap: 4 }}>
            <Text style={[typography.display, { color: theme.text }]}>What&apos;s happening around you?</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Pick an event to prepopulate plan details, or enter a movie manually.
            </Text>
          </View>

          <View style={styles.searchRow}>
            <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="search-outline" size={18} color={theme.textMuted} />
              <TextInput
                value={eventQuery}
                onChangeText={setEventQuery}
                placeholder="Search movies, concerts, comedy..."
                placeholderTextColor={theme.textMuted}
                style={[styles.searchInput, { color: theme.text }]}
              />
            </View>
            <Pressable
              onPress={() => setCityPickerOpen((o) => !o)}
              style={[styles.cityBtn, { backgroundColor: theme.surfaceMuted }]}
            >
              <Ionicons name="location-outline" size={15} color={theme.text} />
              <Text style={[typography.captionStrong, { color: theme.text }]}>
                {form.locationCity}
              </Text>
            </Pressable>
          </View>

          {cityPickerOpen ? (
            <Card style={{ padding: spacing.md }}>
              <CityPicker
                value={form.locationCity}
                onChange={(c, coords) => {
                  updateForm({ locationCity: c, locationCoords: coords ?? null });
                  setCityPickerOpen(false);
                }}
              />
            </Card>
          ) : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {([
              ['any', 'Any Date'],
              ['today', 'Today'],
              ['tomorrow', 'Tomorrow'],
              ['weekend', 'This Weekend'],
              ['custom', 'Choose Date'],
            ] as const).map(([k, lbl]) => (
              <Chip key={k} label={lbl} selected={eventDateFilter === k} onPress={() => setEventDateFilter(k)} />
            ))}
          </ScrollView>

          {eventDateFilter === 'custom' ? (
            <DatePicker
              label="Event date"
              value={eventCustomDate}
              onChange={setEventCustomDate}
              minimumDate={new Date()}
            />
          ) : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {EVENT_CATEGORIES.map((cat) => (
              <Chip
                key={cat}
                label={cat}
                selected={eventCatFilter === cat}
                onPress={() => {
                  setEventCatFilter(cat);
                  if (cat === 'Movies') setError(null);
                }}
              />
            ))}
          </ScrollView>

          {/* Transparent Movie-Specific Manual Flow CTA (never fabricate live showtimes!) */}
          <Card style={[styles.manualMovieBanner, { backgroundColor: theme.surfaceMuted }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: theme.text }]}>
                Going for a movie?
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                Live cinema showtimes aren&apos;t connected yet — enter movie, cinema &amp; showtime manually.
              </Text>
            </View>
            <Button
              title="Enter movie"
              size="sm"
              icon="film-outline"
              onPress={() => setSubView('movie_manual')}
            />
          </Card>

          {liveEventsQuery.data && liveEventsQuery.data.available && liveEventsQuery.data.events.length > 0 ? (
            <Badge label="Live event feed connected" tone="success" />
          ) : (
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              PREVIEW EVENTS ({filteredEvents.length}) · NOT LIVE TICKET INVENTORY
            </Text>
          )}

          {filteredEvents.length === 0 ? (
            <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl }}>
              <Ionicons name="calendar-outline" size={28} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.text }]}>No matching events</Text>
              <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center' }]}>
                Try another category or create your own custom plan.
              </Text>
              <Button
                title="Create Your Own instead"
                size="sm"
                variant="outline"
                onPress={() => setSubView('categories')}
              />
            </Card>
          ) : (
            <View style={{ gap: spacing.md }}>
              {filteredEvents.map((ev) => (
                <Pressable
                  key={ev.id}
                  onPress={() => handleSelectEvent(ev)}
                  style={({ pressed }) => [
                    styles.eventCard,
                    { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.93 : 1 },
                    shadows.card,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                  ]}
                >
                  <Image
                    source={resolveImageSource(ev.imageUrl)}
                    style={styles.eventThumb}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <Badge label={ev.category} tone="neutral" />
                      {ev.priceLabel ? (
                        <Text style={[typography.micro, { color: theme.textSecondary }]}>
                          {ev.priceLabel}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[typography.h3, { color: theme.text }]} numberOfLines={1}>
                      {ev.title}
                    </Text>
                    <Text style={[typography.caption, { color: theme.coral }]}>
                      {format(new Date(ev.startsAt), 'EEE, d MMM · h:mm a')}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
                      {ev.venueName} · {ev.area}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {/* ── FLOW A: MANUAL MOVIE ENTRY (Unverified Transparency) ─────────────── */}
      {form.stage === 1 && subView === 'movie_manual' ? (
        <Card style={styles.sectionCard}>
          <View style={{ gap: 6 }}>
            <Badge label="Manually entered — not verified" tone="warning" icon="information-circle-outline" />
            <Text style={[typography.hero, { color: theme.text }]}>Add your movie plan</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              We never invent live showtimes or seat prices. Your details will be clearly labeled as manually entered.
            </Text>
          </View>
          <Input
            label="Movie name *"
            placeholder="e.g. Enter the film title"
            value={form.movieManual.movieName}
            onChangeText={(txt) =>
              updateForm({ movieManual: { ...form.movieManual, movieName: txt } })
            }
          />
          <Input
            label="Language"
            placeholder="e.g. English, Hindi, Marathi"
            value={form.movieManual.language}
            onChangeText={(txt) =>
              updateForm({ movieManual: { ...form.movieManual, language: txt } })
            }
          />
          <Input
            label="Cinema or screening venue *"
            placeholder="e.g. PVR Kalyani Nagar"
            value={form.movieManual.cinema}
            onChangeText={(txt) =>
              updateForm({ movieManual: { ...form.movieManual, cinema: txt } })
            }
          />
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <DatePicker
                label="Date"
                value={form.dateStr}
                onChange={(v) => updateForm({ dateStr: v })}
                minimumDate={new Date()}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TimePicker
                label="Showtime"
                value={form.movieManual.showtime}
                onChange={(v) =>
                  updateForm({ movieManual: { ...form.movieManual, showtime: v } })
                }
              />
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>
              How are tickets being arranged?
            </Text>
            {TICKET_ARRANGEMENT_OPTIONS.map((opt) => {
              const active = form.ticketArrangement === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => updateForm({ ticketArrangement: opt.key as TicketArrangement })}
                  style={[
                    styles.radioRow,
                    {
                      borderColor: active ? theme.primary : theme.border,
                      backgroundColor: active ? theme.surfaceMuted : theme.surface,
                    },
                  ]}
                >
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={active ? theme.primary : theme.textMuted}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.bodyStrong, { color: theme.text }]}>{opt.title}</Text>
                    <Text style={[typography.caption, { color: theme.textMuted }]}>{opt.desc}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Button title="Continue to Who's Joining" size="lg" onPress={handleContinueMovieManual} />
        </Card>
      ) : null}

      {/* ── FLOW B: CREATE YOUR OWN — 12 IMAGE CATEGORY CARDS ────────────────── */}
      {form.stage === 1 && subView === 'categories' ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: 4 }}>
            <Text style={[typography.display, { color: theme.text }]}>What do you have in mind?</Text>
            <Text style={[typography.body, { color: theme.textMuted }]}>
              Choose an activity. We&apos;ll help you set it up.
            </Text>
          </View>

          <View style={styles.catGrid}>
            {CREATE_YOUR_OWN_CATEGORIES.map((cat) => {
              const selected = form.categoryKey === cat.key;
              return (
                <Pressable
                  key={cat.key}
                  onPress={() => handleSelectCustomCategory(cat)}
                  accessibilityRole="button"
                  accessibilityLabel={cat.name}
                  style={({ pressed }) => [
                    styles.catCard,
                    {
                      width: isWide ? '31.6%' : '48.2%',
                      borderColor: selected ? theme.primary : 'transparent',
                      borderWidth: selected ? 2 : 0,
                      opacity: pressed ? 0.92 : 1,
                    },
                    shadows.card,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                  ]}
                >
                  <Image
                    source={resolveImageSource(cat.imageKey)}
                    style={styles.absFillImg}
                    resizeMode="cover"
                  />
                  <View style={styles.catScrim} />
                  {selected ? (
                    <View style={[styles.catCheck, { backgroundColor: theme.primary }]}>
                      <Ionicons name="checkmark" size={14} color={theme.primaryText} />
                    </View>
                  ) : null}
                  <Text style={styles.catLabel}>{cat.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* ── STAGE 2: DYNAMIC PLAN DETAILS ────────────────────────────────────── */}
      {form.stage === 2 ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: 4 }}>
            <Text style={[typography.display, { color: theme.text }]}>Plan details</Text>
            <Text style={[typography.body, { color: theme.textMuted }]}>
              Just the essentials — tailored for {displayCategoryName}.
            </Text>
          </View>

          <Card style={styles.sectionCard}>
            {/* Title */}
            <Input
              label="Plan title *"
              placeholder={selectedCategoryDef.suggestedTitle}
              value={form.title}
              onChangeText={(txt) => updateForm({ title: txt })}
              maxLength={100}
            />

            {form.categoryKey === 'other' ? (
              <Input
                label="What are you planning? *"
                placeholder="e.g. Pottery, Vinyl Night, Book Club"
                value={form.customCategoryName}
                onChangeText={(txt) => updateForm({ customCategoryName: txt })}
                maxLength={50}
              />
            ) : null}

            {/* Cover Image */}
            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>Cover image</Text>
              <View style={styles.coverBox}>
                <Image source={effectiveCoverSource} style={styles.absFillImg} resizeMode="cover" />
                <View style={styles.coverOverlayBtns}>
                  <Pressable onPress={handlePickGalleryCover} style={styles.coverPillBtn}>
                    <Ionicons name="images-outline" size={14} color="#FAF6F1" />
                    <Text style={styles.coverPillText}>Gallery</Text>
                  </Pressable>
                  <Pressable onPress={() => setShowCoverChoices((o) => !o)} style={styles.coverPillBtn}>
                    <Ionicons name="sparkles-outline" size={14} color="#FAF6F1" />
                    <Text style={styles.coverPillText}>Suggested</Text>
                  </Pressable>
                </View>
              </View>
              {showCoverChoices ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {SUGGESTED_COVERS.map((c) => (
                    <Pressable
                      key={c.key}
                      onPress={() => {
                        updateForm({ coverImageUri: c.key });
                        setShowCoverChoices(false);
                      }}
                      style={[
                        styles.coverSwatch,
                        { borderColor: form.coverImageUri === c.key ? theme.primary : theme.border },
                      ]}
                    >
                      <Image source={resolveImageSource(c.key)} style={styles.absFillImg} resizeMode="cover" />
                      <View style={styles.swatchShade}>
                        <Text style={styles.swatchLabel}>{c.label}</Text>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
            </View>

            {/* Date */}
            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>When is it happening? *</Text>
              <View style={styles.wrap}>
                {datePresets.map((p) => (
                  <Chip
                    key={p.label}
                    label={p.label}
                    selected={form.dateStr === p.value}
                    onPress={() => updateForm({ dateStr: p.value })}
                  />
                ))}
              </View>
              <DatePicker
                label="Choose date"
                value={form.dateStr}
                onChange={(v) => updateForm({ dateStr: v })}
                minimumDate={new Date()}
              />
            </View>

            {/* Time */}
            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>Time *</Text>
              <View style={styles.wrap}>
                {([
                  ['morning', 'Morning', '09:00'],
                  ['afternoon', 'Afternoon', '14:00'],
                  ['evening', 'Evening', '19:30'],
                  ['custom', 'Custom Time', form.timeStr],
                ] as const).map(([key, label, value]) => (
                  <Chip
                    key={key}
                    label={label}
                    selected={form.timePreset === key}
                    onPress={() => updateForm({ timePreset: key, timeStr: value })}
                  />
                ))}
              </View>
              <TimePicker
                label="Exact time"
                value={form.timeStr}
                onChange={(v) => updateForm({ timeStr: v, timePreset: 'custom' })}
              />
            </View>
          </Card>

          {/* Location Card (with strict public locality vs private residential address separation) */}
          <Card style={styles.sectionCard}>
            <View style={{ gap: 4 }}>
              <Text style={[typography.h2, { color: theme.text }]}>
                {selectedCategoryDef.locationHeading}
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                {selectedCategoryDef.locationHint}
              </Text>
            </View>

            <View style={styles.wrap}>
              {['Pune', 'Hyderabad', 'Bengaluru', 'Mumbai', 'Delhi', 'Chennai'].map((c) => (
                <Chip
                  key={c}
                  label={c}
                  selected={form.locationCity === c}
                  onPress={() => updateForm({ locationCity: c, locationArea: '' })}
                />
              ))}
            </View>

            {localities.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  POPULAR LOCALITIES IN {form.locationCity.toUpperCase()}
                </Text>
                <View style={styles.wrap}>
                  {localities.map((loc) => (
                    <Chip
                      key={loc}
                      label={loc}
                      selected={form.locationArea === loc}
                      onPress={() => updateForm({ locationArea: loc })}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <Input
              label={form.isPrivateVenue ? 'Public locality / area (shown on Discover) *' : 'Venue or locality *'}
              placeholder={selectedCategoryDef.locationPlaceholder}
              value={form.isPrivateVenue ? form.locationArea : form.locationVenue}
              onChangeText={(txt) =>
                form.isPrivateVenue
                  ? updateForm({ locationArea: txt })
                  : updateForm({ locationVenue: txt, locationArea: form.locationArea || txt })
              }
              leftIcon="location-outline"
            />

            <View style={[styles.toggleRow, { backgroundColor: theme.surfaceMuted }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>
                  Location to be decided
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  Keep the approx area visible so nearby people can discover this plan.
                </Text>
              </View>
              <Switch
                value={form.locationTbd}
                onValueChange={(v) => updateForm({ locationTbd: v })}
              />
            </View>

            {selectedCategoryDef.supportsPrivateVenue ? (
              <>
                <View style={[styles.toggleRow, { backgroundColor: theme.blush }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Ionicons name="lock-closed" size={14} color={theme.text} />
                      <Text style={[typography.captionStrong, { color: theme.text }]}>
                        Private home / residential venue
                      </Text>
                    </View>
                    <Text style={[typography.micro, { color: theme.textSecondary }]}>
                      Discover &amp; public Plan Details show only your locality. Exact address is revealed ONLY after you accept someone.
                    </Text>
                  </View>
                  <Switch
                    value={form.isPrivateVenue}
                    onValueChange={(v) => updateForm({ isPrivateVenue: v })}
                  />
                </View>

                {form.isPrivateVenue ? (
                  <Input
                    label="Exact address (private — hidden until accepted)"
                    placeholder="Flat no., building name, lane, landmark"
                    value={form.privateAddress}
                    onChangeText={(txt) => updateForm({ privateAddress: txt })}
                    leftIcon="lock-closed-outline"
                    hint="Never shown on Discover cards, public Plan Details, Search, or Profiles."
                  />
                ) : null}
              </>
            ) : null}
          </Card>

          {/* Description + Dynamic Category Extras */}
          <Card style={styles.sectionCard}>
            <Input
              label="Anything people should know? (optional)"
              placeholder="Describe the vibe, what you're planning, or anything people should know before joining..."
              value={form.description}
              onChangeText={(txt) => updateForm({ description: txt })}
              multiline
              maxLength={600}
              hint={`${form.description.length}/600`}
            />

            {selectedCategoryDef.extraFields.length > 0 ? (
              <View style={{ gap: spacing.md, paddingTop: 4 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  OPTIONAL {selectedCategoryDef.name.toUpperCase()} DETAILS
                </Text>
                {selectedCategoryDef.extraFields.map((field) => (
                  <Input
                    key={field.key}
                    label={field.label}
                    placeholder={field.placeholder}
                    value={form.categoryDetails[field.key] ?? ''}
                    onChangeText={(txt) =>
                      updateForm({
                        categoryDetails: { ...form.categoryDetails, [field.key]: txt },
                      })
                    }
                    multiline={field.multiline}
                  />
                ))}
              </View>
            ) : null}
          </Card>
        </View>
      ) : null}

      {/* ── STAGE 3: WHO'S JOINING? ──────────────────────────────────────────── */}
      {form.stage === 3 ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: 4 }}>
            <Text style={[typography.display, { color: theme.text }]}>Who&apos;s joining you?</Text>
            <Text style={[typography.body, { color: theme.textMuted }]}>
              Set up the group you&apos;re looking for.
            </Text>
          </View>

          <Card style={styles.sectionCard}>
            <NumberStepper
              label="How many people are you looking for?"
              hint="Additional people, not including you."
              value={form.extraPeople}
              onChange={(v) => updateForm({ extraPeople: Math.max(1, v ?? 1) })}
              min={1}
              max={30}
            />
            <View style={[styles.capacityNote, { backgroundColor: theme.surfaceMuted }]}>
              <Ionicons name="people-outline" size={16} color={theme.textSecondary} />
              <Text style={[typography.caption, { color: theme.textSecondary, flex: 1 }]}>
                Total group size: {form.extraPeople + 1} (you + {form.extraPeople} spot
                {form.extraPeople === 1 ? '' : 's'} for accepted guests)
              </Text>
            </View>
          </Card>

          {/* Ticket Arrangement when coming from Event flow */}
          {form.path === 'event' ? (
            <Card style={styles.sectionCard}>
              <Text style={[typography.h3, { color: theme.text }]}>
                How are tickets being arranged?
              </Text>
              {TICKET_ARRANGEMENT_OPTIONS.map((opt) => {
                const active = form.ticketArrangement === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => updateForm({ ticketArrangement: opt.key as TicketArrangement })}
                    style={[
                      styles.radioRow,
                      {
                        borderColor: active ? theme.primary : theme.border,
                        backgroundColor: active ? theme.surfaceMuted : theme.surface,
                      },
                    ]}
                  >
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={active ? theme.primary : theme.textMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.bodyStrong, { color: theme.text }]}>{opt.title}</Text>
                      <Text style={[typography.caption, { color: theme.textMuted }]}>{opt.desc}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          ) : null}

          {/* Collapsed Optional Preferences */}
          <Card style={{ gap: spacing.md }}>
            <Pressable
              onPress={() => setPrefsExpanded((o) => !o)}
              style={styles.collapseHeader}
            >
              <View style={{ flex: 1 }}>
                <Text style={[typography.h3, { color: theme.text }]}>Set preferences (Optional)</Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  {form.genderPreference === 'any' && !form.useCustomAge
                    ? 'Everyone is welcome'
                    : `${form.genderPreference === 'any' ? 'Everyone' : form.genderPreference === 'women' ? 'Women' : 'Men'}${
                        form.useCustomAge
                          ? form.minAge === 18 && form.maxAge === 65
                            ? ' · Any age (18+)'
                            : ` · Ages ${form.minAge}–${form.maxAge === 65 ? '65+' : form.maxAge}`
                          : ' · Any age'
                      }`}
                </Text>
              </View>
              <Ionicons
                name={prefsExpanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={theme.textMuted}
              />
            </Pressable>

            {prefsExpanded ? (
              <View style={{ gap: spacing.md, paddingTop: 6 }}>
                <View style={{ gap: 8 }}>
                  <Text style={[typography.captionStrong, { color: theme.text }]}>Gender preference</Text>
                  <View style={styles.wrap}>
                    {([
                      ['any', 'Everyone'],
                      ['women', 'Women'],
                      ['men', 'Men'],
                    ] as const).map(([key, label]) => (
                      <Chip
                        key={key}
                        label={label}
                        selected={form.genderPreference === key}
                        onPress={() => updateForm({ genderPreference: key })}
                      />
                    ))}
                  </View>
                </View>

                <View style={{ gap: 8 }}>
                  <Text style={[typography.captionStrong, { color: theme.text }]}>Age range</Text>
                  <View style={styles.wrap}>
                    <Chip
                      label="Any age (18+)"
                      selected={!form.useCustomAge}
                      onPress={() => updateForm({ useCustomAge: false })}
                    />
                    <Chip
                      label="Set age range"
                      selected={form.useCustomAge}
                      onPress={() => updateForm({ useCustomAge: true })}
                    />
                  </View>
                  {form.useCustomAge ? (
                    <AgeRangeSlider
                      label="Preferred age group"
                      minValue={form.minAge}
                      maxValue={form.maxAge}
                      onChange={(nextMin, nextMax) =>
                        updateForm({ minAge: nextMin, maxAge: nextMax })
                      }
                    />
                  ) : null}
                  <Text style={[typography.micro, { color: theme.textMuted }]}>
                    Preferences guide eligibility display; they are not identity verification. Adults (18+) only.
                  </Text>
                </View>
              </View>
            ) : null}
          </Card>

          {/* INR Budget */}
          <Card style={styles.sectionCard}>
            <Text style={[typography.h3, { color: theme.text }]}>
              {selectedCategoryDef.budgetLabel}
            </Text>
            <View style={styles.wrap}>
              {INR_BUDGET_OPTIONS.map((b) => (
                <Chip
                  key={b.key}
                  label={b.label}
                  selected={form.budgetOption === b.key}
                  onPress={() => updateForm({ budgetOption: b.key })}
                />
              ))}
            </View>
            {form.budgetOption === 'custom' ? (
              <Input
                label="Amount per person (₹)"
                placeholder="e.g. 750"
                keyboardType="number-pad"
                value={form.customBudget}
                onChangeText={(txt) => updateForm({ customBudget: txt.replace(/[^0-9]/g, '') })}
              />
            ) : null}
          </Card>

          {/* Collapsed More Details */}
          <Card style={{ gap: spacing.md }}>
            <Pressable
              onPress={() => setMoreDetailsExpanded((o) => !o)}
              style={styles.collapseHeader}
            >
              <View style={{ flex: 1 }}>
                <Text style={[typography.h3, { color: theme.text }]}>Add more details (Optional)</Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  Dress code, things to bring, special instructions
                </Text>
              </View>
              <Ionicons
                name={moreDetailsExpanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={theme.textMuted}
              />
            </Pressable>
            {moreDetailsExpanded ? (
              <View style={{ gap: spacing.md, paddingTop: 6 }}>
                <Input
                  label="Dress code"
                  placeholder="e.g. Smart casual, comfortable walking shoes"
                  value={form.dressCode}
                  onChangeText={(txt) => updateForm({ dressCode: txt })}
                />
                <Input
                  label="Things to bring"
                  placeholder="e.g. Water bottle, board game, light jacket"
                  value={form.thingsToBring}
                  onChangeText={(txt) => updateForm({ thingsToBring: txt })}
                />
                <Input
                  label="Special instructions"
                  placeholder="e.g. Arrive 10 mins early near the main gate"
                  value={form.specialInstructions}
                  onChangeText={(txt) => updateForm({ specialInstructions: txt })}
                  multiline
                />
              </View>
            ) : null}
          </Card>
        </View>
      ) : null}

      {/* ── STAGE 4: REALISTIC DISCOVERY PREVIEW & PUBLISH ─────────────────────── */}
      {form.stage === 4 ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: 4 }}>
            <Text style={[typography.display, { color: theme.text }]}>Preview your plan</Text>
            <Text style={[typography.body, { color: theme.textMuted }]}>
              This is how your plan will look in Discover.
            </Text>
          </View>

          <View style={[styles.previewCard, shadows.elevated]}>
            <View style={styles.previewCover}>
              <Image source={effectiveCoverSource} style={styles.absFillImg} resizeMode="cover" />
              <View style={styles.previewScrim} />
              <View style={styles.previewBadgesRow}>
                <View style={[styles.catBadge, { backgroundColor: '#3F6B48' }]}>
                  <Text style={styles.catBadgeText}>{displayCategoryName}</Text>
                </View>
                <View style={styles.spotsBadge}>
                  <Text style={styles.spotsBadgeText}>
                    {form.extraPeople} spot{form.extraPeople === 1 ? '' : 's'} left
                  </Text>
                </View>
              </View>
              <View style={styles.previewOverlayInfo}>
                <Text style={styles.previewTitle}>{form.title.trim()}</Text>
                {form.description.trim() ? (
                  <Text style={styles.previewDesc} numberOfLines={2}>
                    {form.description.trim()}
                  </Text>
                ) : null}
                <View style={styles.previewMetaLine}>
                  <Ionicons name="calendar-outline" size={14} color="#FAF6F1" />
                  <Text style={styles.previewMetaText}>{formattedPreviewDate}</Text>
                </View>
                <View style={styles.previewMetaLine}>
                  <Ionicons name="location-outline" size={14} color="#FAF6F1" />
                  <Text style={styles.previewMetaText}>
                    {publicPreviewArea}, {form.locationCity}
                    {form.locationTbd ? ' · TBD' : ''}
                  </Text>
                </View>
                <View style={styles.previewMetaLine}>
                  <Ionicons name="wallet-outline" size={14} color="#FAF6F1" />
                  <Text style={styles.previewMetaText}>
                    {resolvedBudget.label || 'Not specified'}
                  </Text>
                </View>
                <View style={styles.previewHostBar}>
                  <Avatar uri={hostAvatar} name={hostDisplayName} size={28} />
                  <Text style={[styles.previewMetaText, { fontWeight: '600' }]}>
                    {hostFirstName}
                  </Text>
                  <Text style={[styles.previewMetaText, { marginLeft: 'auto', opacity: 0.85 }]}>
                    1 going · {form.extraPeople} open
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <Card style={{ gap: spacing.sm }}>
            <View style={styles.wrap}>
              {form.isPrivateVenue ? (
                <Badge label="Residential address protected" tone="success" icon="lock-closed-outline" />
              ) : null}
              {form.movieManual.active ? (
                <Badge label="Manually entered — not verified" tone="warning" />
              ) : null}
              <Badge
                label={
                  form.genderPreference === 'any'
                    ? 'Everyone welcome'
                    : form.genderPreference === 'women'
                    ? 'Women preferred'
                    : 'Men preferred'
                }
                tone="neutral"
              />
              {form.useCustomAge ? (
                <Badge label={`Ages ${form.minAge}–${form.maxAge}`} tone="neutral" />
              ) : null}
            </View>
            {form.path === 'event' ? (
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                Tickets:{' '}
                {TICKET_ARRANGEMENT_OPTIONS.find((t) => t.key === form.ticketArrangement)?.title}
              </Text>
            ) : null}
            {form.isPrivateVenue && form.privateAddress.trim() ? (
              <Text style={[typography.micro, { color: theme.textMuted }]}>
                Your private address is stored safely and only unlocked for participants you accept.
              </Text>
            ) : null}
          </Card>

          <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center' }]}>
            Your plan will be visible to relevant people on OUTSY. People can save it or request to join.
          </Text>
        </View>
      ) : null}

      {error ? (
        <View
          accessibilityRole="alert"
          style={[styles.errorBox, { backgroundColor: theme.errorSoft, borderColor: theme.error }]}
        >
          <Ionicons name="alert-circle" size={18} color={theme.error} />
          <Text style={[typography.captionStrong, { color: theme.error, flex: 1 }]}>{error}</Text>
        </View>
      ) : null}

      {/* Sticky Footer Action Bar */}
      {form.stage >= 2 ? (
        <View style={styles.footerBar}>
          <Button
            title={form.stage === 4 ? 'Edit Details' : 'Back'}
            variant="outline"
            onPress={() => {
              if (form.stage === 4) updateForm({ stage: 2 });
              else handleBack();
            }}
            style={{ flex: 1 }}
          />
          {form.stage === 2 ? (
            <Button
              title="Continue"
              icon="arrow-forward"
              onPress={() => {
                if (validateStage2()) updateForm({ stage: 3 });
              }}
              style={{ flex: 1.5 }}
            />
          ) : form.stage === 3 ? (
            <Button
              title="Preview Plan"
              icon="eye-outline"
              onPress={() => {
                if (validateStage3()) updateForm({ stage: 4 });
              }}
              style={{ flex: 1.5 }}
            />
          ) : (
            <Button
              title="Publish Plan"
              icon="checkmark-circle"
              loading={submitting}
              disabled={submitting}
              onPress={handlePublish}
              style={{ flex: 1.5 }}
            />
          )}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, paddingBottom: 120 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressBars: { flexDirection: 'row', gap: 6 },
  progressSeg: { flex: 1, height: 4, borderRadius: 2 },
  resumeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    flexWrap: 'wrap',
  },
  twoCardGrid: { gap: spacing.md },
  heroChoiceCard: {
    height: 230,
    borderRadius: radius.xl,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'flex-end',
  },
  absFillImg: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  heroScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(24, 19, 17, 0.44)',
  },
  heroChoiceText: { padding: spacing.xl, gap: 6 },
  choiceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(36, 33, 32, 0.58)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  choiceChipText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 11,
    color: '#FAF6F1',
  },
  heroChoiceTitle: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 28,
    color: '#FAF6F1',
  },
  heroChoiceDesc: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    color: 'rgba(250, 246, 241, 0.9)',
  },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  searchInput: { flex: 1, ...typography.body, paddingVertical: 8 },
  cityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: radius.full,
  },
  manualMovieBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  eventThumb: { width: 78, height: 78, borderRadius: radius.md },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' },
  catCard: {
    height: 132,
    borderRadius: radius.lg,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'flex-end',
    padding: spacing.md,
  },
  catScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(24, 19, 17, 0.4)',
  },
  catCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catLabel: {
    fontFamily: fontFamilies.headingSemi,
    fontSize: 15,
    color: '#FAF6F1',
    zIndex: 1,
  },
  sectionCard: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row2: { flexDirection: 'row', gap: 10 },
  coverBox: {
    height: 170,
    borderRadius: radius.lg,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'flex-end',
  },
  coverOverlayBtns: {
    flexDirection: 'row',
    gap: 8,
    padding: spacing.sm + 2,
  },
  coverPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(36, 33, 32, 0.78)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  coverPillText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 12,
    color: '#FAF6F1',
  },
  coverSwatch: {
    width: 88,
    height: 66,
    borderRadius: radius.md,
    borderWidth: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  swatchShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingVertical: 2,
    alignItems: 'center',
  },
  swatchLabel: { color: '#FAF6F1', fontSize: 10, fontFamily: fontFamilies.bodySemi },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  capacityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  collapseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  previewCard: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: '#242120',
  },
  previewCover: {
    height: 410,
    position: 'relative',
    justifyContent: 'space-between',
    padding: spacing.lg,
  },
  previewScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(24, 19, 17, 0.48)',
  },
  previewBadgesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 2,
  },
  catBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  catBadgeText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 12,
    color: '#FAF6F1',
  },
  spotsBadge: {
    backgroundColor: '#FAF6F1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  spotsBadgeText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 12,
    color: '#242120',
  },
  previewOverlayInfo: { gap: 6, zIndex: 2 },
  previewTitle: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 28,
    color: '#FAF6F1',
  },
  previewDesc: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    color: 'rgba(250, 246, 241, 0.9)',
  },
  previewMetaLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  previewMetaText: {
    fontFamily: fontFamilies.bodyMed,
    fontSize: 13,
    color: '#FAF6F1',
  },
  previewHostBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(250, 246, 241, 0.25)',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  footerBar: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  successHeader: { alignItems: 'center', gap: 8 },
  successBadge: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  successCard: { padding: 0, overflow: 'hidden', ...shadows.card },
  successCover: { width: '100%', height: 180 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
  },
});
