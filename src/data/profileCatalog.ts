// Curated editorial prompts, Social intents, and interest catalog for OUTSY Profiles.

export interface PromptOption {
  category: string;
  question: string;
}

export const PROFILE_PROMPT_CATEGORIES = [
  'All',
  'About Me',
  'My Personality',
  'Travel',
  'Food',
  'Music',
  'Weekend Plans',
  'Social Life',
  'Fun Facts',
  'Things I Love',
  'Conversation Starters',
] as const;

export const PROFILE_PROMPTS: PromptOption[] = [
  { category: 'Weekend Plans', question: 'My ideal Sunday looks like...' },
  { category: 'About Me', question: 'One thing I can talk about for hours...' },
  { category: 'Fun Facts', question: 'The best spontaneous decision I ever made...' },
  { category: 'Food', question: 'My comfort food is...' },
  { category: 'Travel', question: 'My next travel destination is...' },
  { category: 'Weekend Plans', question: 'A perfect evening for me is...' },
  { category: 'My Personality', question: 'Something people are surprised to know about me...' },
  { category: 'Food', question: 'My most controversial food opinion...' },
  { category: 'Conversation Starters', question: 'The quickest way to make me smile...' },
  { category: 'Social Life', question: 'A plan I will never say no to...' },
  { category: 'Music', question: 'The song that instantly puts me in a good mood...' },
  { category: 'Things I Love', question: 'A simple pleasure I never get tired of...' },
];

export const LOOKING_FOR_OPTIONS = [
  'Making new friends',
  'Finding people for weekend plans',
  'Exploring new places',
  'Finding travel buddies',
  'Going to concerts and events',
  'Dinner and cafe plans',
  'Fitness and sports',
  'Meeting people with similar interests',
  'Expanding my social circle',
] as const;

export const CURATED_INTERESTS = [
  'Food & Dining',
  'Travel',
  'Music',
  'Movies & TV',
  'Sports',
  'Fitness',
  'Adventure',
  'Photography',
  'Art & Creativity',
  'Reading',
  'Gaming',
  'Nightlife',
  'Cafes',
  'Nature',
  'Technology',
  'Fashion',
  'Pets',
  'Culture',
  'Social Activities',
  'Board Games',
] as const;
