/**
 * Domain types for AERIQ Kenya flight booking platform.
 */

export type CurrencyCode = 'KES' | 'USD';
export type LangCode = 'en' | 'sw';
export type CabinClass = 'economy' | 'premium' | 'business';
export type TripScope = 'domestic' | 'international';
export type UserRole = 'user' | 'admin';
export type BookingStatus =
  | 'draft'
  | 'held'
  | 'pending_payment'
  | 'paid'
  | 'ticketed'
  | 'cancelled'
  | 'expired';
export type PayMethod = 'mpesa' | 'card' | 'airtel' | 'bank';
export type PayStatus = 'initiated' | 'pending' | 'success' | 'failed' | 'refunded';

export interface Profile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  lang: LangCode;
  currency: CurrencyCode;
  createdAt: string;
}

export interface Airport {
  iata: string;
  name: string;
  city: string;
  countryCode: string;
  tz: string;
  lat: number;
  lng: number;
  scope: TripScope;
}

export interface Airline {
  code: string;
  name: string;
  accentColor: string;
  isLcc: boolean;
}

export interface AircraftType {
  code: string;
  name: string;
  layout: string; // e.g. '2-2', '3-3', '3-3-3'
  rowStart: number;
  rowEnd: number;
  extraLegroomRows: number[];
  exitRows: number[];
}

export interface FlightTemplate {
  id: string;
  airline: string;
  flightNo: string;
  origin: string;
  dest: string;
  depTime: string; // HH:MM EAT
  durationMin: number;
  stops: number;
  via?: string;
  aircraft: string;
  days: number[]; // 1..7 ISO weekday
  scope: TripScope;
  basePrice: number;
  currency: CurrencyCode;
  bagKg: number;
  terminalDep: string;
  terminalArr: string;
  active: boolean;
}

export interface FareIncludes {
  cabinBagKg: number;
  checkedBagKg: number;
  seatSelection: string;
  changes: string;
  refund: string;
  meal: string;
  lounge?: boolean;
  priorityBoarding?: boolean;
}

export interface Fare {
  id: string;
  flightId: string;
  cabin: CabinClass;
  price: number;
  currency: CurrencyCode;
  seatsLeft: number;
  includes: FareIncludes;
}

export interface Flight {
  id: string;
  templateId: string;
  airline: string;
  flightNo: string;
  origin: string;
  dest: string;
  depAt: string; // ISO UTC
  arrAt: string; // ISO UTC
  durationMin: number;
  stops: number;
  via?: string;
  aircraft: string;
  scope: TripScope;
  bagKg: number;
  gate: string;
  terminalDep: string;
  terminalArr: string;
  status: 'scheduled' | 'boarding' | 'delayed' | 'cancelled';
}

export interface FlightSearchResult {
  flight: Flight;
  airlineInfo: Airline;
  originAirport: Airport;
  destAirport: Airport;
  aircraftInfo: AircraftType;
  selectedFare: Fare;
  fares: Fare[];
  badges: ('Cheapest' | 'Fastest' | 'Best value')[];
  arrivesNextDay: boolean;
}

export interface Addon {
  id: string;
  code: string;
  name: string;
  description: string;
  priceKes: number;
  priceUsd: number;
  scope?: TripScope;
  active: boolean;
}

export interface BookingPassenger {
  id: string;
  bookingId: string;
  flightId: string;
  title: 'Mr' | 'Ms' | 'Mrs' | 'Dr';
  firstName: string;
  lastName: string;
  dob: string;
  nationality: string;
  docType: 'id' | 'passport';
  docNumber: string;
  seat?: string;
  seatPrice: number;
  active: boolean;
}

export interface BookingAddon {
  addonId: string;
  code: string;
  name: string;
  qty: number;
  price: number;
}

export interface SeatHold {
  flightId: string;
  seat: string;
  bookingId: string;
  expiresAt: string;
}

export interface Payment {
  id: string;
  bookingId: string;
  method: PayMethod;
  status: PayStatus;
  amount: number;
  currency: CurrencyCode;
  phone?: string;
  providerRef?: string;
  mpesaCheckoutId?: string;
  mpesaReceipt?: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  pnr: string;
  userId: string;
  flightId: string;
  cabin: CabinClass;
  status: BookingStatus;
  adults: number;
  children: number;
  infants: number;
  currency: CurrencyCode;
  subtotal: number;
  taxes: number;
  addonsTotal: number;
  seatsTotal: number;
  total: number;
  fxRate: number;
  contactEmail: string;
  contactPhone: string;
  holdExpiresAt?: string;
  refundAmount?: number;
  cancelledAt?: string;
  createdAt: string;
  passengers: BookingPassenger[];
  addons: BookingAddon[];
  payment?: Payment;
}

export interface SavedPassenger {
  id: string;
  userId: string;
  title: 'Mr' | 'Ms' | 'Mrs' | 'Dr';
  firstName: string;
  lastName: string;
  dob: string;
  nationality: string;
  docType: 'id' | 'passport';
  docNumber: string;
}

export interface Destination {
  iata: string;
  headline: string;
  blurb: string;
  imageUrl?: string;
  groupName: 'kenya' | 'abroad';
  highlights: string[];
}

export interface VisaRule {
  id: number;
  nationality: string;
  toCountry: string;
  requirement: string;
  note: string;
}

export interface EmailLog {
  id: string;
  bookingId?: string;
  toEmail: string;
  subject: string;
  status: 'sent' | 'queued' | 'failed';
  sentAt: string;
}

export interface SearchLog {
  id: string;
  origin: string;
  dest: string;
  travelDate: string;
  cabin: CabinClass;
  scope: TripScope;
  passengersCount: number;
  source: 'manual' | 'ai' | 'explore_3d';
  resultsCount: number;
  queryText?: string;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  category: 'booking' | 'seat' | 'payment' | 'admin' | 'pwa' | 'search';
  action: string;
  actorEmail?: string;
  bookingId?: string;
  pnr?: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface FeedbackLog {
  id: string;
  userEmail: string;
  phone?: string;
  topic: 'booking' | 'mpesa' | 'app_experience' | 'route_request';
  rating: number;
  message: string;
  platform: 'web' | 'android_twa' | 'ios_pwa';
  createdAt: string;
}

