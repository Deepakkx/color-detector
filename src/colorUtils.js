// Small named-color palette used to give the detected color a friendly name.
const NAMED_COLORS = [
  ['Black', 0, 0, 0], ['Charcoal', 54, 69, 79], ['Dim Gray', 105, 105, 105],
  ['Gray', 128, 128, 128], ['Silver', 192, 192, 192], ['White', 255, 255, 255],
  ['Ivory', 255, 255, 240], ['Beige', 245, 245, 220], ['Cream', 255, 253, 208],
  ['Crimson', 220, 20, 60], ['Red', 219, 0, 26], ['Dark Red', 139, 0, 0],
  ['Maroon', 128, 0, 0], ['Burgundy', 128, 0, 32], ['Coral', 255, 127, 80],
  ['Salmon', 250, 128, 114], ['Tomato', 255, 99, 71], ['Orange Red', 255, 69, 0],
  ['Orange', 255, 165, 0], ['Dark Orange', 255, 140, 0], ['Amber', 255, 191, 0],
  ['Gold', 255, 215, 0], ['Yellow', 255, 255, 0], ['Mustard', 225, 173, 1],
  ['Khaki', 195, 176, 145], ['Olive', 128, 128, 0], ['Lime', 50, 205, 50],
  ['Chartreuse', 127, 255, 0], ['Green', 0, 128, 0], ['Forest Green', 34, 139, 34],
  ['Dark Green', 0, 100, 0], ['Mint', 152, 255, 152], ['Sage', 188, 184, 138],
  ['Emerald', 80, 200, 120], ['Teal', 0, 128, 128], ['Turquoise', 64, 224, 208],
  ['Cyan', 0, 255, 255], ['Sky Blue', 135, 206, 235], ['Steel Blue', 70, 130, 180],
  ['Blue', 0, 0, 255], ['Royal Blue', 65, 105, 225], ['Cobalt', 0, 71, 171],
  ['Navy', 0, 0, 128], ['Midnight Blue', 25, 25, 112], ['Indigo', 75, 0, 130],
  ['Violet', 143, 0, 255], ['Purple', 128, 0, 128], ['Lavender', 181, 126, 220],
  ['Plum', 142, 69, 133], ['Magenta', 255, 0, 255], ['Hot Pink', 255, 105, 180],
  ['Pink', 255, 192, 203], ['Rose', 255, 0, 127], ['Brown', 139, 69, 19],
  ['Chocolate', 123, 63, 0], ['Tan', 210, 180, 140], ['Sienna', 160, 82, 45],
  ['Peach', 255, 218, 185], ['Skin', 224, 172, 105],
];

export function colorName(r, g, b) {
  let best = NAMED_COLORS[0];
  let bestD = Infinity;
  for (const c of NAMED_COLORS) {
    // "redmean" weighted distance – cheap and closer to human perception than plain RGB.
    const rm = (r + c[1]) / 2;
    const dr = r - c[1], dg = g - c[2], db = b - c[3];
    const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best[0];
}

export function toHex(r, g, b) {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function colorDistance(a, b) {
  const dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

// Pick white or black text depending on background luminance.
export function textColorFor({ r, g, b }) {
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 150 ? '#111111' : '#FFFFFF';
}
