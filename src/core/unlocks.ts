import type { Medal } from './types';

export type MedalCounts = Record<Exclude<Medal, 'none'>, number>;

export interface Item {
  id: string;
  name: string;
  color: string;
  /** Null when free from the start. */
  need: { tier: Exclude<Medal, 'none'>; count: number } | null;
}

export const SASHES: readonly Item[] = [
  { id: 'vermilion', name: 'Vermilion', color: '#d3291c', need: null },
  { id: 'indigo', name: 'Indigo', color: '#27408f', need: null },
  { id: 'moss', name: 'Moss', color: '#4d6b2c', need: null },
  { id: 'plum', name: 'Plum', color: '#77305f', need: null },
  { id: 'ochre', name: 'Ochre', color: '#c07f12', need: { tier: 'bronze', count: 3 } },
  { id: 'teal', name: 'Deep Teal', color: '#10686b', need: { tier: 'silver', count: 5 } },
  { id: 'dawn', name: 'Dawn', color: '#e2662f', need: { tier: 'gold', count: 5 } },
  { id: 'night', name: 'Night', color: '#2a2540', need: { tier: 'mirror', count: 1 } },
];

export const BLADES: readonly Item[] = [
  { id: 'plain', name: 'Plain Edge', color: '#fbf8f0', need: null },
  { id: 'smoke', name: 'Smoke', color: '#a9a59b', need: { tier: 'bronze', count: 5 } },
  { id: 'persimmon', name: 'Persimmon', color: '#f0a25e', need: { tier: 'silver', count: 3 } },
  { id: 'river', name: 'River Glass', color: '#9fd0cf', need: { tier: 'gold', count: 3 } },
  { id: 'mirror', name: 'Mirror', color: '#dfe9ff', need: { tier: 'mirror', count: 1 } },
];

export function isOpen(item: Item, medals: MedalCounts): boolean {
  return item.need === null || medals[item.need.tier] >= item.need.count;
}

/** The chosen item, or the first one if the choice is unknown or still locked. */
export function chosen(items: readonly Item[], id: string, medals: MedalCounts): Item {
  const hit = items.find((i) => i.id === id);
  return hit && isOpen(hit, medals) ? hit : items[0]!;
}
