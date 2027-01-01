export type PhotoType = 'image/jpeg' | 'image/png' | 'image/webp';

/** A file's photo type, or the API's code for why it isn't a photo to send. */
export type CheckedFile = { type: PhotoType } | { problem: 'TOO_LARGE' | 'UNSUPPORTED_TYPE' };

const maxBytes = 10 * 1024 * 1024;

// One character per byte.
const signatures: [PhotoType, RegExp][] = [
  ['image/jpeg', /^\xff\xd8\xff/],
  ['image/png', /^\x89PNG\r\n\x1a\n/],
  ['image/webp', /^RIFF[^]{4}WEBP/],
];

/** Checks the size, then the first bytes. The file's name and declared type are not trusted. */
export async function checkPhotoFile(file: File): Promise<CheckedFile> {
  if (file.size > maxBytes) {
    return { problem: 'TOO_LARGE' };
  }
  const start = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  const match = signatures.find(([, signature]) => signature.test(start));
  return match ? { type: match[0] } : { problem: 'UNSUPPORTED_TYPE' };
}
