/**
 * Visa and entry requirement lookup helpers.
 */

import type { VisaRule } from './types';

export const SEED_VISA_RULES: VisaRule[] = [
  {
    id: 1,
    nationality: 'KE',
    toCountry: 'KE',
    requirement: 'Domestic ID or Passport',
    note: 'Kenyan citizens may travel on a valid National ID or Passport.',
  },
  {
    id: 2,
    nationality: 'KE',
    toCountry: 'GB',
    requirement: 'UK Visitor Visa Required',
    note: 'Kenyan passport holders require an approved UK Standard Visitor Visa before boarding.',
  },
  {
    id: 3,
    nationality: 'KE',
    toCountry: 'AE',
    requirement: 'UAE Pre-Arranged Visa Required',
    note: 'Kenyan passport holders must hold a pre-arranged UAE tourist or transit visa.',
  },
  {
    id: 4,
    nationality: 'KE',
    toCountry: 'RW',
    requirement: 'Visa-Free (EAC / East Africa)',
    note: 'Kenyan citizens enjoy visa-free entry to Rwanda with a valid passport (min 6 months).',
  },
  {
    id: 5,
    nationality: 'KE',
    toCountry: 'UG',
    requirement: 'Visa-Free (EAC / East Africa)',
    note: 'Kenyan citizens enjoy visa-free entry to Uganda with a valid passport or East African ID.',
  },
  {
    id: 6,
    nationality: 'KE',
    toCountry: 'TZ',
    requirement: 'Visa-Free (EAC)',
    note: 'Kenyan citizens enter Tanzania visa-free with a valid passport (min 6 months validity).',
  },
  {
    id: 7,
    nationality: 'KE',
    toCountry: 'ET',
    requirement: 'Visa on Arrival / e-Visa',
    note: 'Kenyan citizens qualify for visa-free or simplified entry to Ethiopia.',
  },
  {
    id: 8,
    nationality: 'KE',
    toCountry: 'ZA',
    requirement: 'Visa-Free (Up to 90 Days)',
    note: 'Kenyan ordinary passport holders enter South Africa visa-free for up to 90 days per year.',
  },
  {
    id: 9,
    nationality: 'KE',
    toCountry: 'QA',
    requirement: 'Qatar e-Visa / Hayya Required',
    note: 'Check transit or entry authorization via Hayya portal prior to travel.',
  },
  {
    id: 10,
    nationality: 'KE',
    toCountry: 'NL',
    requirement: 'Schengen Visa Required',
    note: 'Kenyan passport holders require a valid Schengen Type C visa for Amsterdam.',
  },
  {
    id: 11,
    nationality: 'KE',
    toCountry: 'TR',
    requirement: 'Turkish Sticker / e-Visa Required',
    note: 'Verify Turkish visa requirements at least 72 hours before departure.',
  },
];

export function lookupVisaRule(nationality: string, toCountry: string): VisaRule {
  const nat = nationality.toUpperCase();
  const dest = toCountry.toUpperCase();

  if (dest === 'KE' && nat !== 'KE') {
    return {
      id: 99,
      nationality: nat,
      toCountry: 'KE',
      requirement: 'Kenya eTA Required',
      note: 'International visitors to Kenya require an Electronic Travel Authorization (etakenya.go.ke) prior to boarding.',
    };
  }

  const exact = SEED_VISA_RULES.find((r) => r.nationality === nat && r.toCountry === dest);
  if (exact) return exact;

  if (dest === 'KE') {
    return SEED_VISA_RULES[0];
  }

  return {
    id: 100,
    nationality: nat,
    toCountry: dest,
    requirement: 'Check Embassy Entry Rules',
    note: 'International travel requires a valid passport with at least 6 months remaining validity.',
  };
}
