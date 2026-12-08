// How a meal looks: its photos, and an icon for foods logged without one.
// Shared by the website and the iPhone app (mobile/).
import type { LogRow } from './nutrition-math';

export type MealPhoto<R> = { path: string; rows: R[] };

// One entry per photo, in the order logged, with the foods it shows.
export function photosOf<R extends Pick<LogRow, 'photo_path'>>(rows: R[]): MealPhoto<R>[] {
  const out = new Map<string, R[]>();
  for (const r of rows) if (r.photo_path) out.set(r.photo_path, [...(out.get(r.photo_path) ?? []), r]);
  return [...out].map(([path, rs]) => ({ path, rows: rs }));
}

// The first match wins, so dishes come before ingredients, and sauces last.
const ICONS: [RegExp, string][] = [
  [/shake|smoothie|juice|soda|\bcola\b/, '🥤'],
  [/coffee|latte|cappuccino|espresso/, '☕'],
  [/\btea\b|matcha/, '🍵'],
  [/beer/, '🍺'],
  [/wine/, '🍷'],
  [/chocolat|candy/, '🍫'],
  [/cookie|biscuit/, '🍪'],
  [/cake|brownie|muffin/, '🍰'],
  [/ice cream|gelato/, '🍨'],
  [/peanut|\bnuts?\b|almond|cashew|walnut|hazelnut/, '🥜'],
  [/banh mi|sandwich/, '🥪'],
  [/burger/, '🍔'],
  [/pizza/, '🍕'],
  [/taco|burrito/, '🌮'],
  [/sushi|sashimi/, '🍣'],
  [/\bpho\b|noodle|ramen|\bbun\b/, '🍜'],
  [/pasta|spaghetti/, '🍝'],
  [/soup|stew|curry|broth/, '🍲'],
  [/salad|lettuce|cabbage|spinach|kale/, '🥗'],
  [/\beggs?\b|omelet/, '🥚'],
  [/shrimp|prawn/, '🍤'],
  [/oyster|clam|mussel|scallop/, '🦪'],
  [/fish|salmon|tuna|\beel\b|\bcod\b/, '🐟'],
  [/chicken|turkey|duck/, '🍗'],
  [/bacon|salami|\bham\b|prosciutto/, '🥓'],
  [/beef|steak|pork|lamb|meat|sausage/, '🥩'],
  [/\brice\b/, '🍚'],
  [/bread|toast|bagel/, '🍞'],
  [/\boat|cereal|granola|porridge|yogh?urt/, '🥣'],
  [/milk/, '🥛'],
  [/fries|potato/, '🥔'],
  [/avocado/, '🥑'],
  [/banana/, '🍌'],
  [/apple/, '🍎'],
  [/mango/, '🥭'],
  [/berr(y|ies)/, '🍓'],
  [/orange|mandarin/, '🍊'],
  [/fruit|grape/, '🍇'],
  [/broccoli|vegetable|bean/, '🥦'],
  [/cheese/, '🧀'],
  [/butter/, '🧈'],
  [/mayo|mustard|ketchup|sauce|dressing|glaze/, '🥄'],
];

export function foodIcon(name: string): string {
  const n = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return ICONS.find(([re]) => re.test(n))?.[1] ?? '🍽️';
}
