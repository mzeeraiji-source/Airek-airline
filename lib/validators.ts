/**
 * Kenyan phone normalization and Zod request validation schemas.
 */

import { z } from 'zod';

/**
 * Normalizes Kenyan phone numbers (+2547xx, 2547xx, 07xx, 01xx) to 2547XXXXXXXX / 2541XXXXXXXX.
 * Returns null if invalid.
 */
export function normalizeKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, '');
  if (/^\+254(7|1)\d{8}$/.test(digits)) {
    return digits.slice(1);
  }
  if (/^254(7|1)\d{8}$/.test(digits)) {
    return digits;
  }
  if (/^0(7|1)\d{8}$/.test(digits)) {
    return `254${digits.slice(1)}`;
  }
  return null;
}

export function formatKenyanDisplayPhone(raw: string): string {
  const norm = normalizeKenyanPhone(raw);
  if (!norm) return raw;
  return `+${norm.slice(0, 3)} ${norm.slice(3, 6)} ${norm.slice(6, 9)} ${norm.slice(9)}`;
}

export const PassengerInputSchema = z.object({
  title: z.enum(['Mr', 'Ms', 'Mrs', 'Dr']),
  firstName: z.string().trim().min(2, 'First name must be at least 2 characters').max(50),
  lastName: z.string().trim().min(2, 'Last name must be at least 2 characters').max(50),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter valid date of birth (YYYY-MM-DD)'),
  nationality: z.string().trim().length(2, 'Use 2-letter country code').default('KE'),
  docType: z.enum(['id', 'passport']),
  docNumber: z
    .string()
    .trim()
    .min(5, 'Document number must be at least 5 characters')
    .max(24),
  savePassenger: z.boolean().optional(),
});

export const CreateBookingSchema = z.object({
  flightId: z.string().min(1),
  cabin: z.enum(['economy', 'premium', 'business']),
  adults: z.number().int().min(1).max(6),
  children: z.number().int().min(0).max(4).default(0),
  infants: z.number().int().min(0).max(2).default(0),
  addonCodes: z.array(z.string()).default([]),
  contactEmail: z.string().email('Valid email address required').optional(),
  contactPhone: z.string().optional(),
});

export const UpdatePassengersSchema = z.object({
  contactEmail: z.string().email('Enter a valid contact email'),
  contactPhone: z.string().refine((val) => normalizeKenyanPhone(val) !== null, {
    message: 'Enter a valid Kenyan phone (+254 7xx / 07xx / 01xx)',
  }),
  passengers: z.array(PassengerInputSchema).min(1),
});

export const MpesaStkSchema = z.object({
  bookingId: z.string().min(1),
  phone: z.string().refine((val) => normalizeKenyanPhone(val) !== null, {
    message: 'Valid Kenyan M-Pesa phone required (+2547... or 07...)',
  }),
});

export const AiSearchResultSchema = z.object({
  origin: z.string().length(3),
  dest: z.string().length(3),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  scope: z.enum(['domestic', 'international']),
  cabin: z.enum(['economy', 'premium', 'business']).default('economy'),
  sortChip: z.enum(['cheapest', 'fastest', 'nonstop', 'morning']).default('cheapest'),
});
