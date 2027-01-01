import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { fireEvent, render, screen, within } from '@testing-library/angular';
import { Auth } from '../core/auth/auth';
import { provideApi } from '../core/provide-api';
import { EditProfile } from './edit-profile';
import { Profile } from './profile';

const ada = {
  id: 'u-1',
  username: 'ada',
  email: 'ada@example.com',
  displayName: 'Ada L.',
  bio: 'Numbers.',
};
const neverEdited = { id: 'u-1', username: 'ada', email: 'ada@example.com' };
const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
const notSaved = 'Your changes could not be saved. Try again.';

@Component({ template: '<p>Another page</p>' })
class OtherPage {}

/** A guard that holds a navigation until the test lets it through. */
let letThrough: (allowed: boolean) => void;
const slowGuard = () => new Promise<boolean>((resolve) => (letThrough = resolve));

async function setup() {
  const view = await render('<router-outlet />', {
    imports: [RouterOutlet],
    providers: [
      provideApi(),
      provideHttpClientTesting(),
      provideRouter([
        { path: '', pathMatch: 'full', component: OtherPage },
        { path: 'profile/edit', component: EditProfile },
        { path: 'u/:username', component: Profile },
        { path: 'other', component: OtherPage },
        { path: 'slow', component: OtherPage, canActivate: [slowGuard] },
      ]),
    ],
  });
  const injector = view.fixture.debugElement.injector;
  const router = injector.get(Router);
  await router.navigateByUrl('/profile/edit');
  return { http: injector.get(HttpTestingController), router, view };
}

/** A request is sent a few ticks after what caused it. */
function request(http: HttpTestingController, method: string, url = '/api/v1/me') {
  return vi.waitFor(() => http.expectOne({ method, url }));
}

async function answerRead(http: HttpTestingController, user: object, etag = '"3"') {
  (await request(http, 'GET')).flush(user, { headers: { ETag: etag } });
}

/** The edit page with the signed-in user's profile loaded. */
async function open(user: object = ada) {
  const page = await setup();
  await answerRead(page.http, user);
  await screen.findByLabelText('Display name');
  return page;
}

const field = (label: 'Display name' | 'Bio') =>
  screen.getByLabelText<HTMLInputElement | HTMLTextAreaElement>(label);

function type(label: 'Display name' | 'Bio', value: string) {
  fireEvent.input(field(label), { target: { value } });
}

const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));

async function sentPatch(http: HttpTestingController) {
  const patch = await request(http, 'PATCH');
  // What goes on the wire: `HttpClient` serializes the object.
  return { patch, body: JSON.parse(patch.request.serializeBody() as string) as unknown };
}

/** Answers the profile page the app goes to after the edit page. */
async function showProfile(http: HttpTestingController, profile: object) {
  (await request(http, 'GET', '/api/v1/users/ada')).flush({
    id: 'u-1',
    username: 'ada',
    followedByMe: false,
    followerCount: 0,
    followingCount: 0,
    ...profile,
  });
  await screen.findByRole('article');
}

/** Lets everything an answer sets off run, a navigation included. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('EditProfile', () => {
  it('shows a loading state, then the current name and bio', async () => {
    const { http } = await setup();

    expect(await screen.findByText('Loading profile…')).toBeTruthy();
    await answerRead(http, ada);

    expect((await screen.findByLabelText<HTMLInputElement>('Display name')).value).toBe('Ada L.');
    expect(field('Bio').value).toBe('Numbers.');
    expect(screen.getByText('8/150')).toBeTruthy();
    expect(screen.queryByLabelText(/username|email/i)).toBeNull();
  });

  it('shows empty fields for a user who never edited', async () => {
    await open(neverEdited);

    expect(field('Display name').value).toBe('');
    expect(field('Bio').value).toBe('');
    expect(screen.getByText('0/150')).toBeTruthy();
  });

  it('offers a retry when the profile cannot be loaded', async () => {
    const { http } = await setup();

    (await request(http, 'GET')).flush({}, { status: 503, statusText: 'Service Unavailable' });
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByRole('alert').textContent).toContain('The profile could not be loaded.');
    fireEvent.click(retry);
    await answerRead(http, ada);

    expect(await screen.findByLabelText('Display name')).toBeTruthy();
  });

  it('sends the trimmed text with If-Match and shows the result on the profile', async () => {
    const { http, router } = await open();

    type('Display name', '  Ada Lovelace ');
    type('Bio', 'Line one\nLine two\n');
    save();

    const { patch, body } = await sentPatch(http);
    expect(body).toEqual({ displayName: 'Ada Lovelace', bio: 'Line one\nLine two' });
    expect(patch.request.headers.get('If-Match')).toBe('"3"');
    expect(patch.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
    const saved = { ...ada, displayName: 'Ada Lovelace', bio: 'Line one\nLine two' };
    patch.flush(saved, { headers: { ETag: '"4"' } });
    await showProfile(http, saved);
    expect(router.url).toBe('/u/ada');
    expect(screen.getByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeTruthy();
  });

  it('sends null for an emptied field, and the profile shows nothing in its place', async () => {
    const { http, view } = await open();
    const signedIn = view.fixture.debugElement.injector.get(Auth).load();
    await answerRead(http, ada);
    await signedIn;

    type('Display name', '   ');
    type('Bio', '');
    save();

    const { patch, body } = await sentPatch(http);
    expect(body).toEqual({ displayName: null, bio: null });
    patch.flush(neverEdited);
    await showProfile(http, {});
    // Ada's own profile: nothing but the username, the counts and the link.
    expect(screen.getByRole('article').textContent.trim()).toMatch(
      /^ada\s*0 followers 0 following\s*Edit profile$/,
    );
  });

  it.each([
    [family, '1/150'],
    ['a\nb', '3/150'],
    ['  ab  ', '2/150'],
  ])('counts %j as %s', async (bio, counter) => {
    await open(neverEdited);

    type('Bio', bio);

    expect(screen.getByText(counter)).toBeTruthy();
  });

  it.each([
    ['Display name', 'a'.repeat(51), 'Name can be at most 50 characters.'],
    ['Bio', 'a'.repeat(151), 'Bio can be at most 150 characters.'],
    [
      'Display name',
      'Ada\u202E',
      "Name has a hidden character that can't be used. Try typing the name instead of pasting it.",
    ],
    [
      'Bio',
      'Ada\u202E',
      "Bio has a hidden character that can't be used. Try typing the bio instead of pasting it.",
    ],
  ] as const)('sends nothing and keeps the text: %s %j', async (label, value, message) => {
    const { http, view } = await open();

    type(label, value);
    save();

    expect((await screen.findByRole('alert')).textContent.trim()).toBe(message);
    expect(field(label).value).toBe(value);
    expect(field(label).getAttribute('aria-invalid')).toBe('true');
    await view.fixture.whenStable();
    http.expectNone({ method: 'PATCH', url: '/api/v1/me' });
  });

  it('shows the field messages for the codes of a 400', async () => {
    const { http } = await open();

    type('Display name', 'Ada');
    type('Bio', 'Hello');
    save();
    (await sentPatch(http)).patch.flush(
      {
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: [
          { field: 'displayName', code: 'INVALID_CHARACTERS' },
          { field: 'bio', code: 'TOO_LONG' },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(await screen.findByText('Bio can be at most 150 characters.')).toBeTruthy();
    expect(screen.getByText(/Name has a hidden character/)).toBeTruthy();
    expect(screen.queryByText(notSaved)).toBeNull();
    expect(field('Display name').value).toBe('Ada');
    expect(field('Bio').value).toBe('Hello');
  });

  it.each([
    [0, 'a network error'],
    [500, 'a server error'],
    [400, 'a 400 that names no known field'],
  ])('keeps the text and says the save failed on %s (%s)', async (status) => {
    const { http, router } = await open();

    type('Bio', 'Still here');
    save();
    const { patch } = await sentPatch(http);
    if (status === 0) {
      patch.error(new ProgressEvent('error'));
    } else {
      const errors = [{ field: 'username', code: 'UNKNOWN_FIELD' }];
      patch.flush({ status, errors }, { status, statusText: 'Error' });
    }

    expect((await screen.findByRole('alert')).textContent.trim()).toBe(notSaved);
    expect(field('Bio').value).toBe('Still here');
    expect(router.url).toBe('/profile/edit');
  });

  it('reads the new ETag after a 412, so the next save sends only what was changed', async () => {
    const { http } = await open();

    type('Bio', 'Mine');
    save();
    (await sentPatch(http)).patch.flush(
      { status: 412, code: 'PRECONDITION_FAILED' },
      { status: 412, statusText: 'Precondition Failed' },
    );
    await answerRead(http, { ...ada, displayName: 'Changed in another tab' }, '"4"');
    expect((await screen.findByRole('alert')).textContent.trim()).toBe(notSaved);
    expect(field('Bio').value).toBe('Mine');
    save();

    const { patch, body } = await sentPatch(http);
    expect(body).toEqual({ bio: 'Mine' });
    expect(patch.request.headers.get('If-Match')).toBe('"4"');
    expect(screen.queryByText(notSaved)).toBeNull();
  });

  it.each([
    ['someone else signed in', '/profile/edit', '/', { ...ada, id: 'u-2' }, 200],
    ['the session ended', '/profile/edit', '/', {}, 401],
    ['the user has left', '/other', '/other', {}, 401],
  ])('ends on the right page after a 412 when %s', async (_case, from, to, user, status) => {
    const { http, router } = await open();
    type('Bio', 'Mine');
    save();
    (await sentPatch(http)).patch.flush({}, { status: 412, statusText: 'Precondition Failed' });
    const read = await request(http, 'GET');
    await router.navigateByUrl(from);
    read.flush(user, { status, statusText: 'Answer', headers: { ETag: '"4"' } });
    await settle();

    expect(router.url).toBe(to);
  });

  it('goes back to the profile on Cancel without saving', async () => {
    const { http, router } = await open();

    type('Display name', 'Someone else');
    fireEvent.click(screen.getByRole('link', { name: 'Cancel' }));
    await showProfile(http, { displayName: 'Ada L.' });

    expect(router.url).toBe('/u/ada');
    expect(screen.getByRole('heading', { level: 1, name: 'Ada L.' })).toBeTruthy();
    http.expectNone({ method: 'PATCH', url: '/api/v1/me' });
  });

  it('locks the fields and offers no Cancel while a save is running', async () => {
    const { http } = await open();
    const cancel = () => screen.queryByRole('link', { name: 'Cancel' });
    type('Bio', 'New');
    save();
    const { patch } = await sentPatch(http);

    await vi.waitFor(() => {
      expect(field('Bio').readOnly).toBe(true);
    });
    expect(field('Display name').readOnly).toBe(true);
    expect(cancel()).toBeNull();

    patch.flush({}, { status: 503, statusText: 'Service Unavailable' });
    await screen.findByRole('alert');

    expect(field('Bio').readOnly).toBe(false);
    expect(field('Display name').readOnly).toBe(false);
    expect(cancel()).toBeTruthy();
  });

  it('does not pull a user back who left while the save was running', async () => {
    const { http, router } = await open();
    type('Bio', 'New');
    save();
    const { patch } = await sentPatch(http);

    await router.navigateByUrl('/other');
    patch.flush(ada);
    await settle();

    expect(router.url).toBe('/other');
  });

  it('does not override a navigation that is still under way when the save ends', async () => {
    const { http, router } = await open();
    type('Bio', 'New');
    save();
    const { patch } = await sentPatch(http);

    const leaving = router.navigateByUrl('/slow');
    await settle();
    patch.flush(ada);
    await settle();
    letThrough(true);
    await leaving;

    expect(router.url).toBe('/slow');
  });
});

describe('EditProfile photo', () => {
  const oldPhoto = { url: '/media/old/400.jpg', smallUrl: '/media/old/128.jpg' };
  const newPhoto = { url: '/media/new/400.jpg', smallUrl: '/media/new/128.jpg' };
  const storage = 'http://s3.localhost:8333/uploads/profiles/p-1?X-Amz-Signature=abc';
  const uploads = '/api/v1/me/photo/uploads';
  const couldNotSave = 'Your photo could not be saved. Try again.';
  const tooLarge = 'The photo must be 10 MB or smaller.';
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const file = new File([jpeg], 'me.jpg', { type: 'image/jpeg' });
  const unsupportedType = 'Choose a JPEG, PNG or WebP photo.';
  const withPhoto = { ...ada, photo: oldPhoto };
  const unsupported =
    "This photo can't be used. Choose another one, or save it as a JPEG and try again.";

  let revoke = vi.fn();
  /** Stands for the browser opening a file, which it can't do with a damaged one. */
  let decode = vi.fn<() => Promise<void>>();
  beforeEach(() => {
    // jsdom has no object URLs and decodes no images.
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = revoke = vi.fn();
    HTMLImageElement.prototype.decode = decode = vi.fn(() => Promise.resolve());
  });

  const input = () => screen.getByLabelText<HTMLInputElement>('Choose photo');
  const shownPhoto = () =>
    screen.getByRole('img', { name: 'Profile photo of ada' }).getAttribute('src');
  const button = (name: 'Save' | 'Cancel') =>
    within(screen.getByRole('group', { name: 'New photo' })).getByRole<HTMLButtonElement>(
      'button',
      { name },
    );

  const frame = () => screen.queryByRole('group', { name: 'New photo' });
  const pick = (chosen: File) => fireEvent.change(input(), { target: { files: [chosen] } });

  /** The preview shows once the file has been checked. */
  function choose(chosen = file) {
    pick(chosen);
    return screen.findByRole('img', { name: 'New photo preview' });
  }

  /** jsdom decodes nothing: says what the browser would, upright, once the preview has loaded. */
  function load(preview: HTMLElement, width = 1600, height = 1200) {
    Object.defineProperties(preview, {
      naturalWidth: { value: width, configurable: true },
      naturalHeight: { value: height, configurable: true },
    });
    fireEvent.load(preview);
  }

  async function chooseAndSave(width?: number, height?: number) {
    load(await choose(), width, height);
    fireEvent.click(button('Save'));
    await settle();
  }

  async function grantUpload(http: HttpTestingController) {
    const upload = await request(http, 'POST', uploads);
    upload.flush({ uploadId: 'p-1', url: storage });
    return upload.request;
  }

  async function storeFile(http: HttpTestingController) {
    const put = await request(http, 'PUT', storage);
    put.flush('');
    return put.request;
  }

  const setPhoto = (http: HttpTestingController) => request(http, 'PUT', '/api/v1/me/photo');

  it.each([
    ['a first photo', ada, 1600, 1200, { x: 200, y: 0, size: 1200 }],
    ['a new one', withPhoto, 900, 1601, { x: 0, y: 350, size: 900 }],
  ])('saves %s: shown here and on the profile', async (_case, user, width, height, crop) => {
    document.cookie = 'XSRF-TOKEN=token';
    const { http } = await open(user);
    const saveText = () => screen.getAllByRole<HTMLButtonElement>('button', { name: 'Save' })[1];

    type('Bio', 'Typed before');
    await chooseAndSave(width, height);
    expect([saveText(), button('Cancel'), input()].map((it) => it.disabled)).not.toContain(false);
    expect(screen.getByRole('status').textContent).toContain('Saving photo…');
    expect(screen.queryByRole('link', { name: 'Cancel' })).toBeNull();
    const upload = await grantUpload(http);
    expect(upload.body).toEqual({ contentType: 'image/jpeg', size: file.size });
    expect(upload.headers.get('X-XSRF-TOKEN')).toBe('token');
    const put = await storeFile(http);
    expect(put.body).toBe(file);
    expect(put.headers.get('Content-Type')).toBe('image/jpeg');
    expect(put.headers.has('X-XSRF-TOKEN')).toBe(false);
    expect([put.credentials, put.withCredentials]).toEqual(['omit', false]);
    const set = await setPhoto(http);
    expect(set.request.body).toEqual({ uploadId: 'p-1', crop });
    set.flush({ ...ada, photo: newPhoto }, { headers: { ETag: '"4"' } });
    await settle();

    expect(shownPhoto()).toBe(newPhoto.url);
    expect(screen.queryByRole('group', { name: 'New photo' })).toBeNull();
    expect(document.activeElement).toBe(input());
    expect(field('Bio').value).toBe('Typed before');
    save();
    const { patch, body } = await sentPatch(http);
    expect(body).toEqual({ bio: 'Typed before' });
    expect(patch.request.headers.get('If-Match')).toBe('"4"');
    patch.flush(ada);
    await showProfile(http, { photo: newPhoto });
    expect(shownPhoto()).toBe(newPhoto.url);
  });

  it('offers Save once the photo has loaded, and sends nothing on Cancel', async () => {
    const { http } = await open(withPhoto);

    const preview = await choose();
    expect(preview.getAttribute('src')).toBe('blob:preview');
    expect(button('Save').disabled).toBe(true);
    load(preview);
    expect(button('Save').disabled).toBe(false);
    fireEvent.click(button('Cancel'));
    await settle();

    expect(screen.queryByRole('group', { name: 'New photo' })).toBeNull();
    expect(shownPhoto()).toBe(oldPhoto.url);
    expect(revoke).toHaveBeenCalledWith('blob:preview');
    expect(document.activeElement).toBe(input());
    http.expectNone(uploads);
  });

  it('offers no photo Save while the name or bio is saving', async () => {
    const { http } = await open();
    type('Bio', 'New');
    save();
    const { patch } = await sentPatch(http);

    load(await choose());
    expect(button('Save').disabled).toBe(true);
    patch.flush({}, { status: 503, statusText: 'Service Unavailable' });
    await screen.findByRole('alert');

    expect(button('Save').disabled).toBe(false);
  });

  it('leaves the page when the photo was saved to another account', async () => {
    const { http, router } = await open();

    await chooseAndSave();
    await grantUpload(http);
    await storeFile(http);
    const other = { ...ada, id: 'u-2', photo: newPhoto };
    (await setPhoto(http)).flush(other, { headers: { ETag: '"u-2-7"' } });
    await settle();

    expect(router.url).toBe('/');
    http.expectNone({ method: 'PATCH', url: '/api/v1/me' });
  });

  const refused = (code: string) => ({
    code: 'VALIDATION_FAILED',
    errors: [{ field: 'file', code }],
  });

  it.each([
    ['upload', 400, refused('UNSUPPORTED_TYPE'), unsupportedType],
    ['upload', 400, refused('TOO_LARGE'), tooLarge],
    ['upload', 429, { code: 'TOO_MANY_REQUESTS' }, couldNotSave],
    ['PUT', 403, '<Error />', couldNotSave],
    ['set', 400, { code: 'PHOTO_UNSUPPORTED' }, unsupported],
    ['set', 400, { code: 'UPLOAD_FILE_TOO_LARGE' }, tooLarge],
    ['set', 503, { code: 'SERVICE_UNAVAILABLE' }, couldNotSave],
    ['set', 0, null, couldNotSave],
  ])(
    'keeps the photo when the %s fails with %i %j, and can try again',
    async (step, status, body, message) => {
      const { http } = await open(withPhoto);

      await chooseAndSave();
      if (step !== 'upload') {
        await grantUpload(http);
      }
      if (step === 'set') {
        await storeFile(http);
      }
      const url = { upload: uploads, PUT: storage, set: '/api/v1/me/photo' }[step];
      const failing = await request(http, step === 'upload' ? 'POST' : 'PUT', url ?? '');
      failing.flush(body, { status, statusText: 'Error' });
      await settle();

      expect(screen.getByRole('alert').textContent.trim()).toBe(message);
      expect(shownPhoto()).toBe(oldPhoto.url);
      fireEvent.click(button('Save'));
      await grantUpload(http);
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  const tenMegabytes = 10 * 1024 * 1024;

  it.each([
    ['a GIF', new File(['GIF89a'], 'me.gif', { type: 'image/gif' }), unsupportedType],
    ['a text file named .jpg', new File(['Hi'], 'me.jpg', { type: 'image/jpeg' }), unsupportedType],
    ['an empty file', new File([], 'me.jpg', { type: 'image/jpeg' }), unsupportedType],
    ['a file over 10 MB', new File([jpeg, new Uint8Array(tenMegabytes)], 'me.jpg'), tooLarge],
    ['a damaged photo', file, unsupported],
  ])('refuses %s before any request, then takes a good photo', async (_case, bad, message) => {
    const { http, view } = await open(withPhoto);
    if (message === unsupported) {
      decode.mockRejectedValueOnce(new DOMException('Invalid image', 'EncodingError'));
    }

    pick(bad);

    expect((await screen.findByRole('alert')).textContent.trim()).toBe(message);
    await view.fixture.whenStable();
    expect(frame()).toBeNull();
    expect(shownPhoto()).toBe(oldPhoto.url);
    http.expectNone(uploads);
    expect(revoke).toHaveBeenCalledTimes(message === unsupported ? 1 : 0);

    await choose();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says a file that cannot be read cannot be used', async () => {
    await open();
    const unreadable = new File([jpeg], 'me.jpg');
    unreadable.slice = () => {
      throw new DOMException('Gone', 'NotReadableError');
    };

    pick(unreadable);

    expect((await screen.findByRole('alert')).textContent.trim()).toBe(unsupported);
    expect(frame()).toBeNull();
  });

  it('accepts a file of exactly 10 MB', async () => {
    await open();

    const largest = new File([jpeg, new Uint8Array(tenMegabytes - jpeg.length)], 'me.jpg');

    expect(await choose(largest)).toBeTruthy();
  });

  it('sends a PNG named .jpg as a PNG', async () => {
    const { http } = await open();
    const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    load(await choose(new File([signature], 'me.jpg', { type: 'image/jpeg' })));
    fireEvent.click(button('Save'));

    const upload = await grantUpload(http);
    expect(upload.body).toEqual({ contentType: 'image/png', size: signature.length });
    expect((await storeFile(http)).headers.get('Content-Type')).toBe('image/png');
  });

  it('takes the frame away while another file is checked', async () => {
    await open();
    load(await choose());

    pick(new File(['GIF89a'], 'me.gif'));

    await screen.findByRole('alert');
    expect(frame()).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:preview');
  });

  it('ignores an earlier choice that finishes opening after a later one', async () => {
    const { view } = await open();
    let finishOpening: () => void = () => undefined;
    decode.mockReturnValueOnce(new Promise<void>((resolve) => (finishOpening = resolve)));
    pick(file);
    await vi.waitFor(() => {
      expect(decode).toHaveBeenCalled();
    });
    expect(frame()).toBeNull();

    pick(new File(['GIF89a'], 'me.gif'));
    await screen.findByRole('alert');
    finishOpening();
    await settle();
    await view.fixture.whenStable();

    expect(frame()).toBeNull();
    expect(screen.getByRole('alert').textContent.trim()).toBe(unsupportedType);
    expect(revoke).toHaveBeenCalledWith('blob:preview');
  });
});
