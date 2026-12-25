// Curated OUTSY Create Plan catalog: 12 visual Create-Your-Own categories,
// 8 Event categories, INR budget presets, and ticket arrangement options.

export type TicketArrangement = 'self' | 'host' | 'coordinate';

export interface CreateCategoryExtraField {
  key: string;
  label: string;
  placeholder: string;
  multiline?: boolean;
}

export interface CreatePlanCategoryDef {
  key: string;
  name: string;
  slug: string;
  suggestedTitle: string;
  imageKey: string;
  defaultExtraPeople: number;
  budgetLabel: string;
  locationHeading: string;
  locationPlaceholder: string;
  locationHint: string;
  supportsPrivateVenue?: boolean;
  defaultPrivateVenue?: boolean;
  extraFields: CreateCategoryExtraField[];
}

export const CREATE_YOUR_OWN_CATEGORIES: CreatePlanCategoryDef[] = [
  {
    key: 'dinner-food',
    name: 'Dinner & Food',
    slug: 'dining',
    suggestedTitle: 'Saturday Dinner',
    imageKey: 'local://plan-rooftop-dinner',
    defaultExtraPeople: 3,
    budgetLabel: 'Expected spend per person',
    locationHeading: 'Where are you eating?',
    locationPlaceholder: 'Search restaurant or neighbourhood',
    locationHint: 'Pick a restaurant, area, or keep it flexible for the group.',
    extraFields: [
      { key: 'cuisine', label: 'Cuisine preference', placeholder: 'e.g. Modern Indian, wood-fired pizza, Pan-Asian' },
      { key: 'restaurant', label: 'Restaurant preference', placeholder: 'e.g. Rooftop seating or casual booth' },
      { key: 'dietary', label: 'Dietary notes', placeholder: 'e.g. Veg-friendly, allergen notes' },
    ],
  },
  {
    key: 'house-party',
    name: 'House Party',
    slug: 'parties',
    suggestedTitle: 'Weekend House Party',
    imageKey: 'local://welcome-hero',
    defaultExtraPeople: 6,
    budgetLabel: 'Expected contribution per person',
    locationHeading: 'Where is the party hosted?',
    locationPlaceholder: 'Public locality (e.g. Koregaon Park)',
    locationHint: 'Only the locality is shown publicly. Your exact address is revealed only after you accept someone.',
    supportsPrivateVenue: true,
    defaultPrivateVenue: true,
    extraFields: [
      { key: 'theme', label: 'Party theme', placeholder: 'e.g. Acoustic terrace night, retro Bollywood' },
      { key: 'foodDrinks', label: 'Food & drinks info', placeholder: 'e.g. Snacks provided, BYOB or shared order' },
      { key: 'houseRules', label: 'House rules', placeholder: 'e.g. Shoes off, respectful volume after 11 PM', multiline: true },
    ],
  },
  {
    key: 'cafe-hopping',
    name: 'Cafe Hopping',
    slug: 'cafes',
    suggestedTitle: 'Sunday Cafe Hopping',
    imageKey: 'local://plan-coffee-games',
    defaultExtraPeople: 3,
    budgetLabel: 'Expected spend per person',
    locationHeading: 'Starting cafe or area',
    locationPlaceholder: 'e.g. Third Wave Coffee, Baner',
    locationHint: 'Exact meeting point can be adjusted in chat later.',
    extraFields: [
      { key: 'cafeCount', label: 'Number of cafes', placeholder: 'e.g. 2–3 stops' },
      { key: 'coffeePref', label: 'Coffee / food preferences', placeholder: 'e.g. Specialty pour-over & croissants' },
    ],
  },
  {
    key: 'travel-trip',
    name: 'Travel / Weekend Trip',
    slug: 'travel',
    suggestedTitle: 'Weekend Road Trip',
    imageKey: 'local://all-set-hero',
    defaultExtraPeople: 4,
    budgetLabel: 'Estimated total cost per person',
    locationHeading: 'Destination & starting point',
    locationPlaceholder: 'e.g. Lonavala · Pickup from Deccan',
    locationHint: 'Share the destination or pickup locality so nearby people can join.',
    extraFields: [
      { key: 'destination', label: 'Destination details', placeholder: 'e.g. Lakeside stay + sunset point' },
      { key: 'tripDuration', label: 'Trip duration', placeholder: 'e.g. 1 day / 2 days 1 night' },
      { key: 'travelMode', label: 'Travel mode', placeholder: 'e.g. Carpool, train, rented SUV' },
      { key: 'stayInfo', label: 'Accommodation / stay', placeholder: 'e.g. Boutique villa or day trip (no stay)' },
    ],
  },
  {
    key: 'movie-night',
    name: 'Movie Night',
    slug: 'movies',
    suggestedTitle: 'Friday Movie Night',
    imageKey: 'local://plan-indie-film',
    defaultExtraPeople: 3,
    budgetLabel: 'Approximate ticket cost',
    locationHeading: 'Which cinema or screening area?',
    locationPlaceholder: 'e.g. PVR Kalyani Nagar',
    locationHint: 'Choose a cinema or area to meet before the show.',
    extraFields: [
      { key: 'movieName', label: 'Movie name', placeholder: 'e.g. Enter the film you plan to watch' },
      { key: 'language', label: 'Language', placeholder: 'e.g. Hindi, English, Marathi' },
      { key: 'showtime', label: 'Showtime note', placeholder: 'e.g. 7:15 PM evening show' },
    ],
  },
  {
    key: 'game-night',
    name: 'Game Night',
    slug: 'gaming',
    suggestedTitle: 'Board Game Night',
    imageKey: 'local://plan-coffee-games',
    defaultExtraPeople: 4,
    budgetLabel: 'Expected spend per person',
    locationHeading: 'Where are you playing?',
    locationPlaceholder: 'Cafe, studio, or locality',
    locationHint: 'For home game nights, turn on private address to keep your home address hidden.',
    supportsPrivateVenue: true,
    defaultPrivateVenue: false,
    extraFields: [
      { key: 'gamesPlanned', label: 'Games planned', placeholder: 'e.g. Catan, Azul, Codenames, UNO' },
    ],
  },
  {
    key: 'adventure-outdoors',
    name: 'Adventure & Outdoors',
    slug: 'hiking',
    suggestedTitle: 'Sunrise Hill Hike',
    imageKey: 'local://plan-hike',
    defaultExtraPeople: 5,
    budgetLabel: 'Estimated budget per person',
    locationHeading: 'Trailhead or starting locality',
    locationPlaceholder: 'e.g. Vetal Tekdi Gate',
    locationHint: 'Add an accessible public meeting spot.',
    extraFields: [
      { key: 'difficulty', label: 'Difficulty / pace', placeholder: 'e.g. Beginner-friendly 5 km walk' },
    ],
  },
  {
    key: 'sports',
    name: 'Sports',
    slug: 'sports',
    suggestedTitle: 'Evening Badminton Session',
    imageKey: 'local://plan-hike',
    defaultExtraPeople: 3,
    budgetLabel: 'Court / entry share per person',
    locationHeading: 'Court, turf, or locality',
    locationPlaceholder: 'e.g. Kalyani Nagar Turf',
    locationHint: 'Pick the venue or area so players nearby can discover it.',
    extraFields: [
      { key: 'sportType', label: 'Sport type', placeholder: 'e.g. Badminton, Padel, Football, Running' },
      { key: 'skillLevel', label: 'Skill level', placeholder: 'e.g. All levels welcome / Intermediate' },
      { key: 'equipment', label: 'Equipment requirements', placeholder: 'e.g. Bring own racket or spare available' },
    ],
  },
  {
    key: 'music',
    name: 'Music',
    slug: 'music',
    suggestedTitle: 'Acoustic Jam & Rooftop Music',
    imageKey: 'local://plan-concert',
    defaultExtraPeople: 4,
    budgetLabel: 'Estimated budget per person',
    locationHeading: 'Venue or neighbourhood',
    locationPlaceholder: 'e.g. Viman Nagar Terrace',
    locationHint: 'Share the venue or area where people will meet.',
    extraFields: [
      { key: 'genre', label: 'Music vibe / genre', placeholder: 'e.g. Indie acoustic, vinyl, Bollywood unplugged' },
    ],
  },
  {
    key: 'shopping',
    name: 'Shopping',
    slug: 'shopping',
    suggestedTitle: 'Weekend Market & Thrift Walk',
    imageKey: 'local://mode-social',
    defaultExtraPeople: 3,
    budgetLabel: 'Estimated spend per person',
    locationHeading: 'Market, mall, or area',
    locationPlaceholder: 'e.g. Phoenix Marketcity / FC Road',
    locationHint: 'Share the starting area for the walk.',
    extraFields: [],
  },
  {
    key: 'photography',
    name: 'Photography',
    slug: 'other',
    suggestedTitle: 'Golden Hour Photowalk',
    imageKey: 'local://all-set-hero',
    defaultExtraPeople: 4,
    budgetLabel: 'Estimated budget per person',
    locationHeading: 'Starting landmark or area',
    locationPlaceholder: 'e.g. Camp Heritage Lanes',
    locationHint: 'Phones, film, and DSLR cameras all welcome.',
    extraFields: [
      { key: 'gearNote', label: 'Camera / style note', placeholder: 'e.g. Street photography, any camera or phone' },
    ],
  },
  {
    key: 'other',
    name: 'Other',
    slug: 'other',
    suggestedTitle: 'Weekend Hangout',
    imageKey: 'local://mode-social',
    defaultExtraPeople: 3,
    budgetLabel: 'Estimated budget per person',
    locationHeading: 'Where is it happening?',
    locationPlaceholder: 'Venue or locality',
    locationHint: 'Share a public venue or approximate area.',
    supportsPrivateVenue: true,
    defaultPrivateVenue: false,
    extraFields: [],
  },
];

export const EVENT_CATEGORIES = [
  'All',
  'Movies',
  'Concerts',
  'Comedy',
  'Sports',
  'Theatre',
  'Exhibitions',
  'Festivals',
  'Other Events',
] as const;

export const TICKET_ARRANGEMENT_OPTIONS: Array<{
  key: TicketArrangement;
  title: string;
  desc: string;
}> = [
  {
    key: 'self',
    title: 'Everyone books their own ticket',
    desc: 'Recommended — no upfront money needed.',
  },
  {
    key: 'host',
    title: "I'll arrange tickets for everyone",
    desc: 'Coordinate seat count and split later once confirmed.',
  },
  {
    key: 'coordinate',
    title: "We'll coordinate together",
    desc: 'Decide seats and booking inside the group chat.',
  },
];

export const INR_BUDGET_OPTIONS: Array<{
  key: string;
  label: string;
  minor: number;
  rangeLabel: string | null;
}> = [
  { key: 'free', label: 'Free', minor: 0, rangeLabel: 'Free' },
  { key: 'under-500', label: 'Under ₹500', minor: 35000, rangeLabel: 'Under ₹500 per person' },
  { key: '500-1000', label: '₹500–₹1,000', minor: 75000, rangeLabel: '₹500–₹1,000 per person' },
  { key: '1000-2000', label: '₹1,000–₹2,000', minor: 150000, rangeLabel: '₹1,000–₹2,000 per person' },
  { key: '2000-plus', label: '₹2,000+', minor: 250000, rangeLabel: '₹2,000+ per person' },
  { key: 'custom', label: 'Custom amount', minor: 0, rangeLabel: null },
  { key: 'undecided', label: 'Not decided yet', minor: 0, rangeLabel: null },
];

export function getCreateCategoryByKey(key?: string | null): CreatePlanCategoryDef {
  return (
    CREATE_YOUR_OWN_CATEGORIES.find((c) => c.key === key) ??
    CREATE_YOUR_OWN_CATEGORIES[CREATE_YOUR_OWN_CATEGORIES.length - 1]
  );
}
