import { compressSync, decompressSync, strFromU8, strToU8 } from 'fflate';

// Each row is self-contained, even if sibling cart rows are later removed.
// Compress shared geometry and production detail before persisting in cart/order config.
export const encodeDesignerSnapshot = (document: unknown): string => {
  const bytes = compressSync(strToU8(JSON.stringify(document)));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};
export const decodeDesignerSnapshot = (value: string, preview = false): any => {
  const binary = atob(value);
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  if (preview) {
    // Automatic previews read order data. Check the gzip output allocation
    // against the designer's 128 MiB file limit before asking fflate to inflate.
    if (bytes.length < 18 || bytes[0] !== 31 || bytes[1] !== 139 || bytes[2] !== 8
      || new DataView(bytes.buffer).getUint32(bytes.length - 4, true) > 128 * 1024 * 1024) {
      throw new Error('Invalid or oversized preview snapshot');
    }
  }
  return JSON.parse(strFromU8(decompressSync(bytes)));
};
