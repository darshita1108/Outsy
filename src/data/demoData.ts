// ============================================================================
// OUTSY — Isolated Development Preview Dataset (clearly labeled in UI)
// Used ONLY when Demo Preview mode is toggled ON (or before Supabase is wired)
// so every flow and edge case can be exercised end-to-end.
// Never written to Supabase and never mixed with live production records.
// ============================================================================

import { addDays, addHours, subDays } from 'date-fns';
import type { PlanSearchRow } from '../types/database';
import type { DiscoveryPerson } from '../services/discoveryService';
import type { DbEvent } from '../services/savedService';
import type { DateDiscoveryCandidate } from '../services/dateService';

const now = new Date();
const iso = (daysFromNow: number, hour: number, minute = 0) => {
  const d = addDays(now, daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const pastIso = (daysAgo: number, hour: number) => {
  const d = subDays(now, daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

export interface DemoParticipantPreview {
  id: string;
  full_name: string;
  first_name: string;
  age?: number;
  avatar_url: string;
  bio?: string;
}

export interface DemoPlan extends PlanSearchRow {
  short_description?: string;
  gallery_urls: string[];
  budget_range_label: string | null;
  expected_duration?: string;
  additional_notes?: {
    dress_code?: string;
    meeting_instructions?: string;
    things_to_bring?: string;
    requirements?: string;
    special_instructions?: string;
  };
  area?: string | null;
  host_age?: number;
  host_bio?: string;
  host_plans_count?: number;
  vibe_tags: string[];
  participants_preview: DemoParticipantPreview[];
  /** Display status override for edge-case testing (Active / Almost Full / Full / Expired / Cancelled) */
  display_status?: 'active' | 'almost_full' | 'full' | 'expired' | 'cancelled';
  /** True when created by the active user via the Create Plan flow */
  is_user_created?: boolean;
  /** Mode the plan was published under */
  host_mode?: 'social' | 'date';
  /** True when exact venue is TBD (public locality is still present) */
  location_tbd?: boolean;
  /** True when host chose a private residential venue (address stored separately & hidden pre-acceptance) */
  is_private_venue?: boolean;
  /** Event / movie ticket arrangement metadata */
  ticket_arrangement?: 'self' | 'host' | 'coordinate';
  /** True when movie/event info was entered manually without a live API */
  manual_event_unverified?: boolean;
  event_details?: {
    event_id?: string;
    event_name?: string;
    movie_name?: string;
    language?: string;
    cinema?: string;
    showtime?: string;
    venue?: string;
    ticket_arrangement?: 'self' | 'host' | 'coordinate';
    unverified?: boolean;
  };
  /** Optional category-specific extra fields (only populated entries displayed) */
  category_details?: Record<string, string>;
}

const AVATARS = {
  ananya: 'local://avatar-ananya',
  rohan: 'local://avatar-rohan',
  kavya: 'https://images.unsplash.com/photo-1614283233556-f35b0c801ef1?w=400&h=400&fit=crop&crop=faces',
  vikram: 'https://images.unsplash.com/photo-1607346256330-dee7af15f7c5?w=400&h=400&fit=crop&crop=faces',
  meera: 'https://images.unsplash.com/photo-1594744803329-e58b31de8bf5?w=400&h=400&fit=crop&crop=faces',
  kabir: 'local://avatar-kabir',
};

export const OUTSY_HERO_IMAGES = {
  welcome: 'local://welcome-hero',
  socialMode: 'local://mode-social',
  dateMode: 'local://mode-date',
  citySunset: 'local://all-set-hero',
  dinnerWarm: 'local://plan-rooftop-dinner',
};

export const DEMO_PLANS: DemoPlan[] = [
  {
    id: 'demo-plan-rooftop-dinner',
    title: 'Rooftop Dinner Night',
    short_description: 'Good food, great people, and a warm evening under fairy lights.',
    description:
      'We have a big corner table booked overlooking the city skyline. Expect wood-fired small plates, easy conversation, and a welcoming crowd — perfect whether you are new to town or just want a fun Saturday night out.',
    category_id: 'demo-cat-dining',
    category_name: 'Food & Dining',
    category_slug: 'dining',
    category_color: '#DCE6D9',
    category_icon: 'restaurant-outline',
    visibility: 'public',
    created_at: now.toISOString(),
    host_id: 'demo-user-ananya',
    host_name: 'Ananya Rao',
    host_age: 26,
    host_bio: 'Loves good food, spontaneous travel & meeting warm, curious people.',
    host_plans_count: 14,
    host_avatar_url: AVATARS.ananya,
    host_phone_verified: true,
    host_identity_verified: true,
    starts_at: iso(2, 19, 30),
    ends_at: iso(2, 22, 30),
    expected_duration: '2.5–3 hours',
    venue_name: 'Koregaon Park',
    area: 'Koregaon Park',
    address: 'Lane 7, Koregaon Park, Pune',
    meeting_point: 'Exact rooftop entrance shared after acceptance',
    city: 'Pune',
    latitude: 18.5362,
    longitude: 73.8939,
    cover_image_url: 'local://plan-rooftop-dinner',
    gallery_urls: [
      'local://plan-rooftop-dinner',
      'local://mode-date',
      'local://welcome-hero',
    ],
    estimated_budget_minor: 75000,
    budget_range_label: '₹600–₹900 per person',
    currency: 'INR',
    max_participants: 5,
    current_participants: 3,
    available_spots: 2,
    gender_preference: 'any',
    preferred_group_size: 'small_group',
    join_mode: 'approval',
    status: 'open',
    display_status: 'almost_full',
    distance_km: 4.0,
    verified_only: false,
    min_age: 21,
    max_age: 34,
    additional_notes: {
      dress_code: 'Smart casual — light jacket recommended for the terrace.',
      meeting_instructions: 'Ask the host stand for Ananya’s OUTSY table once accepted.',
      things_to_bring: 'Good energy and an appetite (we split only what we order).',
    },
    vibe_tags: ['Food & Dining', 'Rooftop', 'Warm Vibe'],
    participants_preview: [
      { id: 'demo-user-ananya', full_name: 'Ananya Rao', first_name: 'Ananya', age: 26, avatar_url: AVATARS.ananya },
      { id: 'demo-user-rohan', full_name: 'Rohan Nair', first_name: 'Rohan', age: 27, avatar_url: AVATARS.rohan },
      { id: 'demo-user-kavya', full_name: 'Kavya Menon', first_name: 'Kavya', age: 25, avatar_url: AVATARS.kavya },
    ],
  },
  {
    id: 'demo-plan-coffee',
    title: 'Slow Coffee & Board Games',
    short_description: 'Sunday pour-overs, Catan, Azul, and easy conversation.',
    description:
      'Claiming a big sunlit courtyard table for specialty coffee and tabletop games. Beginners welcome — we explain every rule in 5 minutes and rotate tables so everyone meets.',
    category_id: 'demo-cat-cafes',
    category_name: 'Cafes',
    category_slug: 'cafes',
    category_color: '#F3EAE2',
    category_icon: 'cafe-outline',
    visibility: 'public',
    created_at: now.toISOString(),
    host_id: 'demo-user-rohan',
    host_name: 'Rohan Nair',
    host_age: 27,
    host_bio: 'Moved cities recently — always down for board games, espresso, or morning walks.',
    host_plans_count: 9,
    host_avatar_url: AVATARS.rohan,
    host_phone_verified: true,
    host_identity_verified: false,
    starts_at: iso(1, 16, 0),
    ends_at: iso(1, 19, 0),
    expected_duration: '3 hours',
    venue_name: 'Baner Courtyard Cafe',
    area: 'Baner',
    address: 'Baner High Street area, Pune',
    meeting_point: 'Outdoor courtyard table shared once confirmed',
    city: 'Pune',
    latitude: 18.5590,
    longitude: 73.7868,
    cover_image_url: 'local://plan-coffee-games',
    gallery_urls: [
      'local://plan-coffee-games',
      'local://mode-social',
    ],
    estimated_budget_minor: 45000,
    budget_range_label: '₹350–₹550 per person',
    currency: 'INR',
    max_participants: 6,
    current_participants: 3,
    available_spots: 3,
    gender_preference: 'any',
    preferred_group_size: 'small_group',
    join_mode: 'approval',
    status: 'open',
    display_status: 'active',
    distance_km: 2.3,
    verified_only: false,
    min_age: 18,
    max_age: 35,
    additional_notes: {
      things_to_bring: 'Feel free to bring a favourite compact card game.',
      meeting_instructions: 'I’ll wear a green overshirt near the bookshelf.',
    },
    vibe_tags: ['Cafes', 'Board Games', 'Chill'],
    participants_preview: [
      { id: 'demo-user-rohan', full_name: 'Rohan Nair', first_name: 'Rohan', age: 27, avatar_url: AVATARS.rohan },
      { id: 'demo-user-meera', full_name: 'Meera Iyer', first_name: 'Meera', age: 26, avatar_url: AVATARS.meera },
      { id: 'demo-user-kabir', full_name: 'Kabir Sen', first_name: 'Kabir', age: 26, avatar_url: AVATARS.kabir },
    ],
  },
  {
    id: 'demo-plan-movie',
    title: 'Evening Indie Film & Gelato',
    short_description: 'Watch a critically acclaimed screening, then chat over dessert.',
    description:
      'Grabbing center rows for the 7:15 PM show, then walking five minutes for artisanal gelato to share thoughts on the film.',
    category_id: 'demo-cat-movies',
    category_name: 'Movies',
    category_slug: 'movies',
    category_color: '#ECEAF4',
    category_icon: 'film-outline',
    visibility: 'public',
    created_at: now.toISOString(),
    host_id: 'demo-user-kavya',
    host_name: 'Kavya Menon',
    host_age: 25,
    host_bio: 'Cinephile, bookstore browser, and always hunting for the best tiramisu.',
    host_plans_count: 11,
    host_avatar_url: AVATARS.kavya,
    host_phone_verified: true,
    host_identity_verified: true,
    starts_at: iso(0, 19, 15),
    ends_at: iso(0, 22, 30),
    expected_duration: '3 hours',
    venue_name: 'Kalyani Nagar Multiplex',
    area: 'Kalyani Nagar',
    address: 'Kalyani Nagar, Pune',
    meeting_point: 'Lobby kiosk 15 mins before showtime',
    city: 'Pune',
    latitude: 18.5463,
    longitude: 73.9033,
    cover_image_url: 'local://plan-indie-film',
    gallery_urls: [
      'local://plan-indie-film',
      'local://plan-concert',
    ],
    estimated_budget_minor: 55000,
    budget_range_label: '₹450–₹650 per person',
    currency: 'INR',
    max_participants: 5,
    current_participants: 2,
    available_spots: 3,
    gender_preference: 'any',
    preferred_group_size: 'small_group',
    join_mode: 'approval',
    status: 'open',
    display_status: 'active',
    distance_km: 1.8,
    verified_only: false,
    min_age: 18,
    max_age: 34,
    additional_notes: {
      requirements: 'We’ll coordinate seat row numbers together in chat before booking.',
    },
    vibe_tags: ['Movies', 'Evening', 'Relaxed'],
    participants_preview: [
      { id: 'demo-user-kavya', full_name: 'Kavya Menon', first_name: 'Kavya', age: 25, avatar_url: AVATARS.kavya },
      { id: 'demo-user-ananya', full_name: 'Ananya Rao', first_name: 'Ananya', age: 26, avatar_url: AVATARS.ananya },
    ],
  },
  {
    id: 'demo-plan-jam',
    title: 'Sunset Rooftop Indie Concert',
    short_description: 'Acoustic live set at golden hour with mocktails & skyline views.',
    description:
      'Local indie trio playing an intimate sunset set on the terrace. Come early for good seating and easy intros before the music kicks off.',
    category_id: 'demo-cat-concerts',
    category_name: 'Concerts',
    category_slug: 'concerts',
    category_color: '#EEDBD7',
    category_icon: 'musical-notes-outline',
    visibility: 'public',
    created_at: now.toISOString(),
    host_id: 'demo-user-kabir',
    host_name: 'Kabir Sen',
    host_age: 26,
    host_bio: 'Live music nerd, vinyl collector, and terrible-but-enthusiastic guitarist.',
    host_plans_count: 8,
    host_avatar_url: AVATARS.kabir,
    host_phone_verified: true,
    host_identity_verified: false,
    starts_at: iso(3, 18, 0),
    ends_at: iso(3, 21, 30),
    expected_duration: '3.5 hours',
    venue_name: 'Viman Nagar Terrace',
    area: 'Viman Nagar',
    address: 'Viman Nagar, Pune',
    meeting_point: 'Near entrance ticket counter',
    city: 'Pune',
    latitude: 18.5679,
    longitude: 73.9143,
    cover_image_url: 'local://plan-concert',
    gallery_urls: [
      'local://plan-concert',
      'local://plan-rooftop-dinner',
    ],
    estimated_budget_minor: 95000,
    budget_range_label: '₹800–₹1,200 per person',
    currency: 'INR',
    max_participants: 8,
    current_participants: 4,
    available_spots: 4,
    gender_preference: 'any',
    preferred_group_size: 'small_group',
    join_mode: 'approval',
    status: 'open',
    display_status: 'active',
    distance_km: 5.5,
    verified_only: false,
    min_age: 21,
    max_age: 35,
    additional_notes: {
      dress_code: 'Relaxed evening wear.',
    },
    vibe_tags: ['Concerts', 'Music', 'Sunset'],
    participants_preview: [
      { id: 'demo-user-kabir', full_name: 'Kabir Sen', first_name: 'Kabir', age: 26, avatar_url: AVATARS.kabir },
      { id: 'demo-user-ananya', full_name: 'Ananya Rao', first_name: 'Ananya', age: 26, avatar_url: AVATARS.ananya },
      { id: 'demo-user-rohan', full_name: 'Rohan Nair', first_name: 'Rohan', age: 27, avatar_url: AVATARS.rohan },
      { id: 'demo-user-vikram', full_name: 'Vikram Dev', first_name: 'Vikram', age: 28, avatar_url: AVATARS.vikram },
    ],
  },
  {
    id: 'demo-plan-trek',
    title: 'Sunrise Hill Hike & Filter Coffee',
    short_description: 'Easy 5 km morning trail with sunrise views and breakfast after.',
    description:
      'Beginner-friendly morning walk up the hill followed by South Indian breakfast and hot filter coffee at the base. Carpooling arranged in chat once accepted.',
    category_id: 'demo-cat-hiking',
    category_name: 'Adventure',
    category_slug: 'hiking',
    category_color: '#DCE6D9',
    category_icon: 'trail-sign-outline',
    visibility: 'public',
    created_at: now.toISOString(),
    host_id: 'demo-user-vikram',
    host_name: 'Vikram Dev',
    host_age: 28,
    host_bio: 'Weekend hiker, road-trip planner, and sunrise photographer.',
    host_plans_count: 19,
    host_avatar_url: AVATARS.vikram,
    host_phone_verified: true,
    host_identity_verified: true,
    starts_at: iso(4, 6, 0),
    ends_at: iso(4, 10, 0),
    expected_duration: '4 hours',
    venue_name: 'Vetal Tekdi Trailhead',
    area: 'Model Colony',
    address: 'Vetal Tekdi area, Pune',
    meeting_point: 'Main trail parking gate',
    city: 'Pune',
    latitude: 18.5284,
    longitude: 73.8226,
    cover_image_url: 'local://plan-hike',
    gallery_urls: [
      'local://plan-hike',
      'local://all-set-hero',
    ],
    estimated_budget_minor: 0,
    budget_range_label: null, // Tests "Not specified" budget handling cleanly!
    currency: 'INR',
    max_participants: 10,
    current_participants: 6,
    available_spots: 4,
    gender_preference: 'any',
    preferred_group_size: 'both',
    join_mode: 'approval',
    status: 'open',
    display_status: 'active',
    distance_km: 8.6,
    verified_only: false,
    min_age: 18,
    max_age: 40,
    additional_notes: {
      things_to_bring: 'Walking shoes, water bottle, and sunglasses.',
    },
    vibe_tags: ['Adventure', 'Outdoors', 'Morning'],
    participants_preview: [
      { id: 'demo-user-vikram', full_name: 'Vikram Dev', first_name: 'Vikram', age: 28, avatar_url: AVATARS.vikram },
      { id: 'demo-user-meera', full_name: 'Meera Iyer', first_name: 'Meera', age: 26, avatar_url: AVATARS.meera },
      { id: 'demo-user-rohan', full_name: 'Rohan Nair', first_name: 'Rohan', age: 27, avatar_url: AVATARS.rohan },
    ],
  },
  {
    id: 'demo-plan-weekend-trip',
    title: 'Weekend Lonavala Road Trip',
    short_description: 'Scenic drive, lakeside brunch, and sunset viewpoint stop.',
    description:
      'One-day Saturday road trip escaping the city. Sharing fuel evenly, stopping at a cozy café by the lake, and returning by 8 PM.',
    category_id: 'demo-cat-travel',
    category_name: 'Travel',
    category_slug: 'travel',
    category_color: '#E3ECEA',
    category_icon: 'airplane-outline',
    visibility: 'public',
    created_at: now.toISOString(),
    host_id: 'demo-user-meera',
    host_name: 'Meera Iyer',
    host_age: 26,
    host_bio: 'Food writer mapping out weekend escapes and hidden bakeries.',
    host_plans_count: 12,
    host_avatar_url: AVATARS.meera,
    host_phone_verified: true,
    host_identity_verified: true,
    starts_at: iso(6, 7, 30),
    ends_at: iso(6, 20, 0),
    expected_duration: 'Full day',
    venue_name: 'Deccan Gymkhana Pickup',
    area: 'Deccan',
    address: 'Deccan Gymkhana, Pune',
    meeting_point: 'Pickup spot shared after acceptance',
    city: 'Pune',
    latitude: 18.5167,
    longitude: 73.8414,
    cover_image_url:
      'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=1200&q=85&auto=format&fit=crop',
    gallery_urls: [
      'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=1200&q=85&auto=format&fit=crop',
      'https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=1200&q=85&auto=format&fit=crop',
    ],
    estimated_budget_minor: 150000,
    budget_range_label: '₹1,200–₹1,800 per person',
    currency: 'INR',
    max_participants: 4,
    current_participants: 4,
    available_spots: 0,
    gender_preference: 'any',
    preferred_group_size: 'small_group',
    join_mode: 'approval',
    status: 'closed',
    display_status: 'full',
    distance_km: 12.2,
    verified_only: false,
    min_age: 21,
    max_age: 35,
    vibe_tags: ['Travel', 'Weekend', 'Road Trip'],
    participants_preview: [
      { id: 'demo-user-meera', full_name: 'Meera Iyer', first_name: 'Meera', age: 26, avatar_url: AVATARS.meera },
      { id: 'demo-user-vikram', full_name: 'Vikram Dev', first_name: 'Vikram', age: 28, avatar_url: AVATARS.vikram },
      { id: 'demo-user-ananya', full_name: 'Ananya Rao', first_name: 'Ananya', age: 26, avatar_url: AVATARS.ananya },
      { id: 'demo-user-kabir', full_name: 'Kabir Sen', first_name: 'Kabir', age: 26, avatar_url: AVATARS.kabir },
    ],
  },
  {
    id: 'demo-plan-pottery',
    title: 'Ceramic Studio & Chai Afternoon',
    short_description: 'Try beginner wheel-throwing with small-group conversation.',
    description:
      'Relaxed Sunday art & culture session hosted at a sunlit ceramic studio. You get to take home one handmade piece after firing!',
    category_id: 'demo-cat-workshops',
    category_name: 'Art & Culture',
    category_slug: 'workshops',
    category_color: '#F1E4E6',
    category_icon: 'brush-outline',
    visibility: 'public',
    created_at: now.toISOString(),
    host_id: 'demo-user-kavya',
    host_name: 'Kavya Menon',
    host_age: 25,
    host_bio: 'Cinephile, ceramic hobbyist & bookstore explorer.',
    host_plans_count: 11,
    host_avatar_url: AVATARS.kavya,
    host_phone_verified: true,
    host_identity_verified: true,
    starts_at: iso(5, 14, 0),
    ends_at: iso(5, 16, 30),
    expected_duration: '2.5 hours',
    venue_name: 'Jubilee Hills Studio',
    area: 'Jubilee Hills',
    address: 'Road No. 36, Jubilee Hills, Hyderabad',
    meeting_point: 'Studio courtyard gate',
    city: 'Hyderabad',
    latitude: 17.4312,
    longitude: 78.4071,
    cover_image_url:
      'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=1200&q=85&auto=format&fit=crop',
    gallery_urls: [
      'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=1200&q=85&auto=format&fit=crop',
    ],
    estimated_budget_minor: 110000,
    budget_range_label: '₹950–₹1,250 per person',
    currency: 'INR',
    max_participants: 6,
    current_participants: 3,
    available_spots: 3,
    gender_preference: 'any',
    preferred_group_size: 'small_group',
    join_mode: 'approval',
    status: 'open',
    display_status: 'active',
    distance_km: 3.1,
    verified_only: false,
    min_age: 18,
    max_age: 35,
    vibe_tags: ['Art & Culture', 'Creative', 'Small Group'],
    participants_preview: [
      { id: 'demo-user-kavya', full_name: 'Kavya Menon', first_name: 'Kavya', age: 25, avatar_url: AVATARS.kavya },
      { id: 'demo-user-meera', full_name: 'Meera Iyer', first_name: 'Meera', age: 26, avatar_url: AVATARS.meera },
      { id: 'demo-user-rohan', full_name: 'Rohan Nair', first_name: 'Rohan', age: 27, avatar_url: AVATARS.rohan },
    ],
  },
  {
    id: 'demo-plan-expired-example',
    title: 'Golden Hour Photowalk (Past)',
    short_description: 'Past sunset photowalk through heritage lanes.',
    description: 'This past plan demonstrates how expired plans are safely marked and non-joinable.',
    category_id: 'demo-cat-other',
    category_name: 'Photography',
    category_slug: 'other',
    category_color: '#F3EAE2',
    category_icon: 'camera-outline',
    visibility: 'public',
    created_at: pastIso(5, 12),
    host_id: 'demo-user-vikram',
    host_name: 'Vikram Dev',
    host_age: 28,
    host_bio: 'Weekend hiker & film photographer.',
    host_plans_count: 19,
    host_avatar_url: AVATARS.vikram,
    host_phone_verified: true,
    host_identity_verified: true,
    starts_at: pastIso(2, 17),
    ends_at: pastIso(2, 19),
    venue_name: 'Camp Heritage Lanes',
    area: 'Camp',
    address: 'Camp, Pune',
    meeting_point: null,
    city: 'Pune',
    latitude: 18.5160,
    longitude: 73.8800,
    cover_image_url:
      'https://images.unsplash.com/photo-1452587925148-ce544e77e70d?w=1200&q=85&auto=format&fit=crop',
    gallery_urls: [
      'https://images.unsplash.com/photo-1452587925148-ce544e77e70d?w=1200&q=85&auto=format&fit=crop',
    ],
    estimated_budget_minor: 0,
    budget_range_label: 'Free',
    currency: 'INR',
    max_participants: 6,
    current_participants: 5,
    available_spots: 0,
    gender_preference: 'any',
    preferred_group_size: 'small_group',
    join_mode: 'approval',
    status: 'completed',
    display_status: 'expired',
    distance_km: 6.4,
    verified_only: false,
    min_age: 18,
    max_age: 40,
    vibe_tags: ['Photography', 'Completed'],
    participants_preview: [
      { id: 'demo-user-vikram', full_name: 'Vikram Dev', first_name: 'Vikram', age: 28, avatar_url: AVATARS.vikram },
    ],
  },
];

export const DEMO_PEOPLE: DiscoveryPerson[] = [
  {
    id: 'demo-user-ananya',
    full_name: 'Ananya Rao',
    avatar_url: AVATARS.ananya,
    city: 'Pune',
    bio: 'Product designer who loves rooftop dinners, specialty coffee, indie gigs, and bringing warm people together.',
    birth_year: 2000,
    phone_verified: true,
    identity_verified: true,
    interests: ['Food & Dining', 'Cafes', 'Concerts', 'Photography'],
  },
  {
    id: 'demo-user-rohan',
    full_name: 'Rohan Nair',
    avatar_url: AVATARS.rohan,
    city: 'Pune',
    bio: 'Always down for Catan, morning badminton, or discovering a new specialty coffee bar.',
    birth_year: 1999,
    phone_verified: true,
    identity_verified: false,
    interests: ['Board Games', 'Sports', 'Cafes', 'Fitness'],
  },
  {
    id: 'demo-user-kavya',
    full_name: 'Kavya Menon',
    avatar_url: AVATARS.kavya,
    city: 'Pune',
    bio: 'Cinephile & ceramic hobbyist. Hosting indie movie runs and quiet afternoon workshops.',
    birth_year: 2001,
    phone_verified: true,
    identity_verified: true,
    interests: ['Movies', 'Art & Culture', 'Food & Dining', 'Cafes'],
  },
  {
    id: 'demo-user-vikram',
    full_name: 'Vikram Dev',
    avatar_url: AVATARS.vikram,
    city: 'Pune',
    bio: 'Weekend hiker, road-trip planner, and part-time photographer chasing golden-hour spots.',
    birth_year: 1998,
    phone_verified: true,
    identity_verified: true,
    interests: ['Adventure', 'Travel', 'Photography', 'Exploring New Places'],
  },
  {
    id: 'demo-user-meera',
    full_name: 'Meera Iyer',
    avatar_url: AVATARS.meera,
    city: 'Pune',
    bio: 'Food writer mapping out weekend escapes and hidden bakeries across town.',
    birth_year: 2000,
    phone_verified: true,
    identity_verified: true,
    interests: ['Food & Dining', 'Travel', 'Art & Culture', 'Music'],
  },
  {
    id: 'demo-user-kabir',
    full_name: 'Kabir Sen',
    avatar_url: AVATARS.kabir,
    city: 'Pune',
    bio: 'Plays acoustic guitar poorly and hosts rooftop listening sessions enthusiastically.',
    birth_year: 2000,
    phone_verified: true,
    identity_verified: false,
    interests: ['Music', 'Concerts', 'Nightlife', 'Board Games'],
  },
];

export const DEMO_EVENTS: DbEvent[] = [
  {
    id: 'demo-event-1',
    source_id: null,
    external_id: null,
    category_id: null,
    title: 'Sunset Vinyl Listening Session',
    description:
      'Open-air listening session featuring curated indie, lo-fi, and classic Bollywood vinyl sets on a warm rooftop sound system. Bring a friend or meet fellow music lovers over iced mocktails and wood-fired snacks.',
    starts_at: iso(1, 18, 30),
    ends_at: iso(1, 22, 0),
    venue_name: 'Koregaon Courtyard',
    area: 'Koregaon Park',
    city: 'Pune',
    address: 'Lane 6, Koregaon Park, Pune',
    latitude: 18.5362,
    longitude: 73.8939,
    image_url: 'local://plan-concert',
    booking_url: null,
    price_label: '₹499 per person',
    status: 'upcoming',
    created_at: now.toISOString(),
  },
  {
    id: 'demo-event-2',
    source_id: null,
    external_id: null,
    category_id: null,
    title: 'Weekend Pottery & Pour-Over',
    description:
      'Beginner-friendly 2.5-hour wheel-throwing and hand-building workshop inside a sunlit studio. Includes all clay, tools, glazing, one take-home ceramic piece, and a specialty pour-over coffee.',
    starts_at: iso(2, 11, 0),
    ends_at: iso(2, 13, 30),
    venue_name: 'Clay & Calm Studio',
    area: 'Baner',
    city: 'Pune',
    address: 'Baner High Street, Pune',
    latitude: 18.5590,
    longitude: 73.7868,
    image_url: 'local://plan-coffee-games',
    booking_url: null,
    price_label: '₹1,200 per person',
    status: 'upcoming',
    created_at: now.toISOString(),
  },
  {
    id: 'demo-event-3',
    source_id: null,
    external_id: null,
    category_id: null,
    title: 'Rooftop Stand-Up Comedy Night',
    description:
      'Six local comics testing brand-new material in an intimate fairy-lit terrace venue. Doors open 30 minutes early for seating, craft sodas, and easy group intros.',
    starts_at: iso(3, 20, 0),
    ends_at: iso(3, 22, 0),
    venue_name: 'The Terrace Room',
    area: 'Viman Nagar',
    city: 'Pune',
    address: 'Viman Nagar, Pune',
    latitude: 18.5679,
    longitude: 73.9143,
    image_url: 'local://plan-rooftop-dinner',
    booking_url: null,
    price_label: '₹399 per person',
    status: 'upcoming',
    created_at: now.toISOString(),
  },
  {
    id: 'demo-event-4',
    source_id: null,
    external_id: null,
    category_id: null,
    title: 'Under-the-Stars Indie Film Night',
    description:
      'Curated outdoor screening of an award-winning indie drama with wireless headphones, cozy floor cushions, fresh popcorn, and a relaxed 20-minute post-movie discussion.',
    starts_at: iso(4, 19, 30),
    ends_at: iso(4, 22, 30),
    venue_name: 'Kalyani Garden Amphitheatre',
    area: 'Kalyani Nagar',
    city: 'Pune',
    address: 'Kalyani Nagar, Pune',
    latitude: 18.5463,
    longitude: 73.9033,
    image_url: 'local://plan-indie-film',
    booking_url: null,
    price_label: '₹550 per person',
    status: 'upcoming',
    created_at: now.toISOString(),
  },
  {
    id: 'demo-event-5',
    source_id: null,
    external_id: null,
    category_id: null,
    title: 'Sunday Run Club & Matcha Social',
    description:
      'Easy, conversational 5 km social run suitable for all paces — nobody gets left behind. Ends at a neighborhood roastery for iced matcha, cold brew, and breakfast.',
    starts_at: iso(5, 6, 45),
    ends_at: iso(5, 9, 0),
    venue_name: 'Osho Park Loop',
    area: 'Koregaon Park',
    city: 'Pune',
    address: 'North Main Road, Koregaon Park, Pune',
    latitude: 18.5368,
    longitude: 73.8891,
    image_url: 'local://plan-hike',
    booking_url: null,
    price_label: 'Free entry',
    status: 'upcoming',
    created_at: now.toISOString(),
  },
];

export const DEMO_CONVERSATIONS = [
  {
    id: 'demo-conv-1',
    plan_id: 'demo-plan-rooftop-dinner',
    title: 'Rooftop Dinner Night',
    last_message: 'Ananya: Table confirmed on the terrace! Meet by 7:30 PM.',
    updated_at: addHours(now, -1).toISOString(),
    unread_count: 2,
    member_count: 3,
    cover_image_url: DEMO_PLANS[0].cover_image_url,
  },
  {
    id: 'demo-conv-2',
    plan_id: 'demo-plan-coffee',
    title: 'Slow Coffee & Board Games',
    last_message: 'Rohan: Bringing Catan + Azul. See everyone Sunday!',
    updated_at: addHours(now, -4).toISOString(),
    unread_count: 0,
    member_count: 3,
    cover_image_url: DEMO_PLANS[1].cover_image_url,
  },
];

export const DEMO_NOTIFICATIONS = [
  {
    id: 'demo-notif-1',
    title: 'Welcome to OUTSY',
    body: 'Swipe right to save plans to Interested, or open Plan Details to request to join.',
    created_at: addHours(now, -1).toISOString(),
    is_read: false,
    type: 'system',
  },
  {
    id: 'demo-notif-2',
    title: '2 spots left nearby',
    body: 'Rooftop Dinner Night in Koregaon Park is almost full.',
    created_at: addHours(now, -3).toISOString(),
    is_read: false,
    type: 'plan_update',
  },
];

export const DEMO_DATE_CANDIDATES: DateDiscoveryCandidate[] = [
  {
    user_id: 'demo-date-1',
    display_name: 'Tara',
    age: 24,
    city: 'Pune',
    distance_km: 2.3,
    bio: 'Architect who loves indie cinema, Sunday farmers markets, and slow coffee walks.',
    intentions: 'meaningful_connection',
    photos: ['https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=900&q=85&auto=format&fit=crop'],
    prompts: [
      { question: 'My ideal first date', answer: 'Pour-over coffee followed by wandering through a bookstore.' },
    ],
    interests: ['Architecture', 'Movies', 'Cafes', 'Travel'],
    phone_verified: true,
    identity_verified: true,
    height_cm: null,
    drinking: null,
    smoking: null,
  },
  {
    user_id: 'demo-date-2',
    display_name: 'Ishaan',
    age: 26,
    city: 'Pune',
    distance_km: 3.1,
    bio: 'Music producer & weekend trail runner. Bonus points if you know a great ramen spot.',
    intentions: 'long_term',
    photos: ['https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=900&q=85&auto=format&fit=crop'],
    prompts: [
      { question: 'Green flag I look for', answer: 'Laughs easily and says yes to spontaneous Tuesday dinners.' },
    ],
    interests: ['Music', 'Fitness', 'Food & Dining', 'Concerts'],
    phone_verified: true,
    identity_verified: false,
    height_cm: null,
    drinking: null,
    smoking: null,
  },
];

export const DEMO_EXPENSE_SUMMARY = {
  totalSpentMinor: 260000,
  youPaidMinor: 120000,
  youOweMinor: 45000,
  youAreOwedMinor: 75000,
  items: [
    { id: 'ex1', title: 'Rooftop Dinner Table Split', payer: 'Ananya Rao', totalMinor: 225000, yourShareMinor: 75000, plan: 'Rooftop Dinner Night' },
    { id: 'ex2', title: 'Pour-Overs & Snacks', payer: 'You', totalMinor: 120000, yourShareMinor: 40000, plan: 'Slow Coffee & Board Games' },
  ],
};

export function getDemoPlanDisplayStatus(plan: DemoPlan): 'active' | 'almost_full' | 'full' | 'expired' | 'cancelled' {
  if (plan.display_status) return plan.display_status;
  if (plan.status === 'cancelled') return 'cancelled';
  if (plan.status === 'completed' || new Date(plan.starts_at).getTime() < Date.now()) return 'expired';
  const left = Math.max(0, plan.available_spots ?? plan.max_participants - plan.current_participants);
  if (left === 0 || plan.status === 'closed') return 'full';
  if (left <= 2) return 'almost_full';
  return 'active';
}
