/**
 * Deterministic aircraft seat map generator and seat pricing logic.
 */

import type { AircraftType, CurrencyCode, SeatHold, TripScope } from './types';

export type SeatPosition = 'Window' | 'Middle' | 'Aisle';
export type SeatStatus = 'available' | 'taken' | 'held_other' | 'held_mine';

export interface SeatCell {
  code: string;
  row: number;
  col: string;
  position: SeatPosition;
  extraLegroom: boolean;
  exitRow: boolean;
  status: SeatStatus;
  price: number;
  currency: CurrencyCode;
}

export interface SeatRow {
  row: number;
  exitRow: boolean;
  extraLegroom: boolean;
  groups: SeatCell[][];
}

function hashSeat(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function getLayoutColumns(layout: string): string[][] {
  const counts = layout.split('-').map((n) => parseInt(n, 10));
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J'];
  const groups: string[][] = [];
  let idx = 0;
  for (const count of counts) {
    const group: string[] = [];
    for (let i = 0; i < count; i++) {
      group.push(letters[idx] ?? 'X');
      idx++;
    }
    groups.push(group);
  }
  return groups;
}

export function getSeatPosition(
  groupIdx: number,
  colIdxInGroup: number,
  groupLen: number,
  totalGroups: number
): SeatPosition {
  if (groupIdx === 0 && colIdxInGroup === 0) return 'Window';
  if (groupIdx === totalGroups - 1 && colIdxInGroup === groupLen - 1) return 'Window';
  if (colIdxInGroup === 0 || colIdxInGroup === groupLen - 1) return 'Aisle';
  return 'Middle';
}

export function buildSeatMap(params: {
  flightId: string;
  aircraft: AircraftType;
  scope: TripScope;
  currency: CurrencyCode;
  bookedSeats: string[];
  holds: SeatHold[];
  currentBookingId?: string;
}): SeatRow[] {
  const { flightId, aircraft, scope, currency, bookedSeats, holds, currentBookingId } = params;
  const groupsTemplate = getLayoutColumns(aircraft.layout);
  const bookedSet = new Set(bookedSeats);
  const holdMap = new Map<string, SeatHold>();
  const nowMs = Date.now();

  for (const h of holds) {
    if (h.flightId === flightId && new Date(h.expiresAt).getTime() > nowMs) {
      holdMap.set(h.seat, h);
    }
  }

  const fillRatio = 0.35 + hashSeat(flightId) * 0.18; // deterministic 35%-53% base fill
  const rows: SeatRow[] = [];

  for (let row = aircraft.rowStart; row <= aircraft.rowEnd; row++) {
    const exitRow = aircraft.exitRows.includes(row);
    const extraLegroom = aircraft.extraLegroomRows.includes(row);
    const groups: SeatCell[][] = [];

    groupsTemplate.forEach((colGroup, gIdx) => {
      const cells: SeatCell[] = colGroup.map((col, cIdx) => {
        const code = `${row}${col}`;
        const position = getSeatPosition(gIdx, cIdx, colGroup.length, groupsTemplate.length);

        let status: SeatStatus = 'available';
        const hold = holdMap.get(code);

        if (bookedSet.has(code)) {
          status = 'taken';
        } else if (hold) {
          status = hold.bookingId === currentBookingId ? 'held_mine' : 'held_other';
        } else if (hashSeat(`${flightId}:${code}`) < fillRatio) {
          status = 'taken';
        }

        const extraCost = extraLegroom
          ? currency === 'KES'
            ? scope === 'domestic'
              ? 1500
              : 2500
            : 25
          : 0;

        return {
          code,
          row,
          col,
          position,
          extraLegroom,
          exitRow,
          status,
          price: extraCost,
          currency,
        };
      });
      groups.push(cells);
    });

    rows.push({ row, exitRow, extraLegroom, groups });
  }

  return rows;
}
