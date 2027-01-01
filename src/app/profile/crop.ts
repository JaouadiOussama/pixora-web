import type { PhotoCrop } from '../api';

/** A photo's size in pixels, upright. */
export interface PhotoSize {
  width: number;
  height: number;
}

/** The part of the photo in the frame. `x` and `y` keep fractions, so that small moves add up. */
export type Square = PhotoCrop;

/** At zoom 1 the square is the largest that fits the photo. */
export const maxZoom = 4;

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/** The square of this size nearest to `x`, `y` that stays inside the photo. */
const inside = ({ width, height }: PhotoSize, { x, y, size }: Square): Square => ({
  x: clamp(x, width - size),
  y: clamp(y, height - size),
  size,
});

export function centredSquare({ width, height }: PhotoSize): Square {
  const size = Math.min(width, height);
  return { x: Math.floor((width - size) / 2), y: Math.floor((height - size) / 2), size };
}

/** Moves the square over the photo, by pixels of the photo. */
export function moveSquare(photo: PhotoSize, { x, y, size }: Square, dx: number, dy: number) {
  return inside(photo, { x: x + dx, y: y + dy, size });
}

/** The square at this zoom, around the same centre. */
export function zoomSquare(photo: PhotoSize, square: Square, zoom: number) {
  const size = Math.max(1, Math.round(Math.min(photo.width, photo.height) / zoom));
  const shift = (square.size - size) / 2;
  return inside(photo, { x: square.x + shift, y: square.y + shift, size });
}

/** In whole pixels, as the API takes it. A whole `size` keeps the rounded square inside. */
export function toCrop({ x, y, size }: Square): PhotoCrop {
  return { x: Math.round(x), y: Math.round(y), size };
}
