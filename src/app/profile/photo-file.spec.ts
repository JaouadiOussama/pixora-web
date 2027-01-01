import { checkPhotoFile } from './photo-file';

const jpeg = [0xff, 0xd8, 0xff, 0xe0];
const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const webp = 'RIFF\0\0\0\0WEBPVP8 ';

const file = (content: number[] | string) =>
  new File([typeof content === 'string' ? content : new Uint8Array(content)], 'me.jpg', {
    type: 'image/jpeg',
  });

/** A JPEG of exactly this many bytes. */
const sized = (bytes: number) =>
  new File([new Uint8Array(jpeg), new Uint8Array(bytes - jpeg.length)], 'me.jpg');

describe('checkPhotoFile', () => {
  it.each([
    ['JPEG', jpeg, 'image/jpeg'],
    ['PNG', png, 'image/png'],
    ['WebP', webp, 'image/webp'],
  ])('takes the type of a %s from its first bytes, not its name', async (_case, content, type) => {
    expect(await checkPhotoFile(file(content))).toEqual({ type });
  });

  it.each([
    ['a GIF', 'GIF89a'],
    ['a PDF', '%PDF-1.7'],
    ['a text file', 'Hello'],
    ['an empty file', ''],
    ['a RIFF file that is not WebP', 'RIFF\0\0\0\0WAVEfmt '],
    ['a PNG signature cut short', '\u0089PNG'],
  ])('refuses %s', async (_case, content) => {
    expect(await checkPhotoFile(file(content))).toEqual({ problem: 'UNSUPPORTED_TYPE' });
  });

  it('accepts a file of exactly 10 MB', async () => {
    expect(await checkPhotoFile(sized(10 * 1024 * 1024))).toEqual({ type: 'image/jpeg' });
  });

  it('refuses a file over 10 MB, whatever is in it', async () => {
    const tooLarge = { problem: 'TOO_LARGE' };

    expect(await checkPhotoFile(sized(10 * 1024 * 1024 + 1))).toEqual(tooLarge);
    expect(await checkPhotoFile(new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'a'))).toEqual(
      tooLarge,
    );
  });
});
