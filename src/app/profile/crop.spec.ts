import { centredSquare, maxZoom, moveSquare, toCrop, zoomSquare } from './crop';

const landscape = { width: 1600, height: 1200 };

describe('crop', () => {
  it.each([
    ['a landscape photo', landscape, { x: 200, y: 0, size: 1200 }],
    ['a portrait photo', { width: 900, height: 1601 }, { x: 0, y: 350, size: 900 }],
  ])('starts on the largest centred square of %s', (_case, photo, square) => {
    expect(centredSquare(photo)).toEqual(square);
  });

  it.each([
    ['left', -9999, 0, { x: 0, y: 300 }],
    ['right', 9999, 0, { x: 1000, y: 300 }],
    ['top', 0, -9999, { x: 500, y: 0 }],
    ['bottom', 0, 9999, { x: 500, y: 600 }],
  ])('stops at the %s edge', (_case, dx, dy, corner) => {
    const square = { x: 500, y: 300, size: 600 };

    expect(moveSquare(landscape, square, dx, dy)).toEqual({ ...corner, size: 600 });
  });

  it('zooms around the centre, up to the highest zoom and back', () => {
    const closest = zoomSquare(landscape, centredSquare(landscape), maxZoom);

    expect(closest).toEqual({ x: 650, y: 450, size: 300 });
    expect(zoomSquare(landscape, closest, 1)).toEqual(centredSquare(landscape));
  });

  it('stays inside the photo when zoomed out from a corner', () => {
    const corner = { x: 1300, y: 900, size: 300 };

    expect(zoomSquare(landscape, corner, 1)).toEqual({ x: 400, y: 0, size: 1200 });
  });

  it('sends whole pixels that stay inside the photo', () => {
    const photo = { width: 101, height: 77 };
    const square = zoomSquare(photo, centredSquare(photo), 3);
    const { x, y, size } = toCrop(moveSquare(photo, square, 999.6, 999.6));

    expect([x, y, size].every(Number.isInteger)).toBe(true);
    expect([x + size, y + size]).toEqual([101, 77]);
    expect(toCrop({ x: 0.4, y: 10.6, size: 26 })).toEqual({ x: 0, y: 11, size: 26 });
  });

  it('never asks for less than one pixel', () => {
    const dot = { width: 1, height: 1 };

    expect(toCrop(zoomSquare(dot, centredSquare(dot), maxZoom))).toEqual({ x: 0, y: 0, size: 1 });
  });
});
