export const PROFILE = 'com.partycompass/character';
export const SETTINGS = 'com.partycompass/settings';
export const DEFAULTS = { edge: 'bottom', enabled: true, bar: true, numbers: true, armor: true, frame: 'round' };

export function settingsOf(raw) {
  const result = { ...DEFAULTS };
  if (['left', 'right', 'bottom'].includes(raw?.edge)) result.edge = raw.edge;
  if (['round', 'square'].includes(raw?.frame)) result.frame = raw.frame;
  for (const key of ['enabled', 'bar', 'numbers', 'armor']) {
    if (typeof raw?.[key] === 'boolean') result[key] = raw[key];
  }
  return result;
}

function number(...values) {
  for (const value of values) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) continue;
    const n = Number(value);
    if (Number.isSafeInteger(n) && n >= 0 && n <= 999999) return n;
  }
  return null;
}

export async function makePortrait(file) {
  if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG, or WebP portrait under 10 MB.');
  }
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('This portrait could not be opened.'); }
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  try {
    const crop = Math.min(bitmap.width, bitmap.height);
    for (const size of [144, 112, 84, 64, 48]) {
      canvas.width = canvas.height = size;
      context.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, size, size);
      const portrait = canvas.toDataURL('image/webp', 0.7);
      if (portrait.length <= 6500) return portrait;
    }
    throw new Error('This image could not be resized for the party HUD.');
  } finally { bitmap.close(); }
}

export function safePortrait(value) {
  return typeof value === 'string' && value.length <= 6500 &&
    /^data:image\/(webp|png|jpeg);base64,[a-z0-9+/=]+$/i.test(value) ? value : '';
}

export function optionalNumber(value) {
  return number(value);
}
