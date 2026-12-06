/**
 * Deterministic vector barcode generator for boarding passes.
 */

export interface BarcodeBar {
  x: number;
  width: number;
}

export function generateBarcodeBars(code: string): { bars: BarcodeBar[]; totalWidth: number } {
  const bars: BarcodeBar[] = [];
  let x = 0;

  // Start guard
  bars.push({ x, width: 2 }, { x: x + 4, width: 1 }, { x: x + 7, width: 2 });
  x += 11;

  for (let i = 0; i < code.length; i++) {
    const charCode = code.charCodeAt(i);
    for (let bit = 0; bit < 6; bit++) {
      const isWide = ((charCode >> bit) & 1) === 1;
      const w = isWide ? 3 : 1;
      if (bit % 2 === 0) {
        bars.push({ x, width: w });
      }
      x += w + 1;
    }
    x += 1;
  }

  // Stop guard
  bars.push({ x, width: 2 }, { x: x + 3, width: 1 }, { x: x + 6, width: 2 });
  x += 8;

  return { bars, totalWidth: x };
}
