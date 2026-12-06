/**
 * English and Swahili localization dictionary for AERIQ Kenya.
 */

import type { LangCode } from './types';

const en = {
  brand: 'AERIQ',
  navBook: 'Book',
  navTrips: 'My trips',
  navExplore: 'Explore',
  navProfile: 'Profile',
  navAdmin: 'Admin',
  signIn: 'Sign in',
  signOut: 'Sign out',
  greetingMorning: 'Good morning',
  greetingAfternoon: 'Good afternoon',
  greetingEvening: 'Good evening',
  heroHeading: 'Where are you flying next?',
  heroSubheading: 'Book flights across Kenya and over 90 countries worldwide.',
  meruNotice: 'Nearest airports to Meru: Nanyuki (NYK), Nairobi (NBO)',
  domestic: 'Domestic',
  international: 'International',
  from: 'From',
  to: 'To',
  departure: 'Departure',
  returnOpt: 'Return (optional)',
  passengers: 'Passengers',
  cabin: 'Cabin',
  searchFlights: 'Search flights',
  popularKenya: 'Popular in Kenya',
  flyAbroad: 'Fly abroad',
  airlinePartners: 'Airline partners',
  moreAirlines: '+40 more',
  promoTitle: 'Travel in style across East Africa & beyond',
  promoBody: 'Flexible fares, instant M-Pesa checkout, and live seat holds.',
  cheapest: 'Cheapest',
  fastest: 'Fastest',
  nonstop: 'Nonstop',
  morning: 'Morning',
  noFlights: 'No scheduled flights match those filters.',
  clearFilters: 'Reset filters',
  continue: 'Continue',
  fareSelection: 'Choose your fare',
  whatsIncluded: "What's included",
  optionalAddons: 'Optional add-ons',
  stepPassengers: 'Passengers',
  stepSeats: 'Seats',
  stepPayment: 'Payment',
  payMpesa: 'Pay with M-Pesa',
  downloadPdf: 'Download PDF',
  addCalendar: 'Add to calendar',
  shareWhatsapp: 'Share on WhatsApp',
  upcoming: 'Upcoming',
  past: 'Past & Cancelled',
  cancelBooking: 'Cancel booking',
  askAeriq: 'Ask AERIQ',
  language: 'Language',
  currency: 'Display currency',
  whatsappSupport: 'WhatsApp support (Meru)',
  demoFaresNote: 'Demo fares for simulation · FX estimate',
};

const sw: typeof en = {
  brand: 'AERIQ',
  navBook: 'Weka nafasi',
  navTrips: 'Safari zangu',
  navExplore: 'Gundua',
  navProfile: 'Wasifu',
  navAdmin: 'Usimamizi',
  signIn: 'Ingia',
  signOut: 'Toka',
  greetingMorning: 'Habari ya asubuhi',
  greetingAfternoon: 'Habari ya mchana',
  greetingEvening: 'Habari ya jioni',
  heroHeading: 'Unasafiri wapi leo?',
  heroSubheading: 'Weka tiketi za ndege ndani ya Kenya na nchi zaidi ya 90 duniani.',
  meruNotice: 'Viwanja vilivyo karibu na Meru: Nanyuki (NYK), Nairobi (NBO)',
  domestic: 'Ndani ya Kenya',
  international: 'Kimataifa',
  from: 'Kutoka',
  to: 'Kwenda',
  departure: 'Tarehe ya kuondoka',
  returnOpt: 'Kurudi (hiari)',
  passengers: 'Abiria',
  cabin: 'Daraja',
  searchFlights: 'Tafuta ndege',
  popularKenya: 'Maarufu Kenya',
  flyAbroad: 'Safiri nje ya nchi',
  airlinePartners: 'Mashirika ya ndege',
  moreAirlines: '+40 zaidi',
  promoTitle: 'Safiri kwa starehe Afrika Mashariki na duniani',
  promoBody: 'Nauli nafuu, malipo ya papo hapo kwa M-Pesa, na uhifadhi wa kiti.',
  cheapest: 'Nafuu zaidi',
  fastest: 'Haraka zaidi',
  nonstop: 'Moja kwa moja',
  morning: 'Asubuhi',
  noFlights: 'Hakuna ndege zilizopatikana kwa vigezo hivi.',
  clearFilters: 'Weka upya vichujio',
  continue: 'Endelea',
  fareSelection: 'Chagua daraja la nauli',
  whatsIncluded: 'Vilivyojumuishwa',
  optionalAddons: 'Huduma za ziada',
  stepPassengers: 'Abiria',
  stepSeats: 'Viti',
  stepPayment: 'Malipo',
  payMpesa: 'Lipa kwa M-Pesa',
  downloadPdf: 'Pakua PDF',
  addCalendar: 'Weka kwenye kalenda',
  shareWhatsapp: 'Shiriki WhatsApp',
  upcoming: 'Zinazokuja',
  past: 'Zilizopita',
  cancelBooking: 'Ghairi safari',
  askAeriq: 'Uliza AERIQ',
  language: 'Lugha',
  currency: 'Sarafu ya kuonyesha',
  whatsappSupport: 'Msaada wa WhatsApp (Meru)',
  demoFaresNote: 'Nauli za majaribio · Makadirio ya sarafu',
};

export const translations = { en, sw };

export function getCopy(lang: LangCode) {
  return translations[lang] ?? translations.en;
}

export function getNairobiGreeting(lang: LangCode, hourOverride?: number): string {
  const hour =
    hourOverride ??
    parseInt(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Nairobi',
        hour: 'numeric',
        hour12: false,
      }).format(new Date()),
      10
    );
  const t = getCopy(lang);
  if (hour < 12) return t.greetingMorning;
  if (hour < 17) return t.greetingAfternoon;
  return t.greetingEvening;
}
