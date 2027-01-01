import { HttpClient } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  createProfilePhotoUpload,
  type CurrentUser,
  type PhotoCrop,
  type Problem,
  setProfilePhoto,
} from '../api';
import { checkPhotoFile, type PhotoType } from './photo-file';
import { PhotoFrame } from './photo-frame';

const notSaved = 'Your photo could not be saved. Try again.';
const tooLarge = 'The photo must be 10 MB or smaller.';
const messages = new Map([
  ['UNSUPPORTED_TYPE', 'Choose a JPEG, PNG or WebP photo.'],
  [
    'PHOTO_UNSUPPORTED',
    "This photo can't be used. Choose another one, or save it as a JPEG and try again.",
  ],
  ['TOO_LARGE', tooLarge],
  ['UPLOAD_FILE_TOO_LARGE', tooLarge],
]);

/** The message for a problem's own code, or for the codes of its fields. */
function messageFor(error: unknown): string {
  // A network error and a failed upload to storage have no problem body.
  const problem = error as Partial<Problem> | null | undefined;
  const codes = [problem?.code, ...(problem?.errors ?? []).map(({ code }) => code)];
  return codes.map((code) => messages.get(code ?? '')).find(Boolean) ?? notSaved;
}

/** Rejects when the browser can't open the photo. */
async function decode(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
}

interface Chosen {
  file: File;
  /** Found in the file's first bytes. */
  type: PhotoType;
  preview: string;
}

/** Chooses a new profile photo, lets the user frame it, and saves it. */
@Component({
  selector: 'app-photo-editor',
  imports: [PhotoFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host,
    fieldset {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.5rem;
      margin: 1rem 0;
      padding: 0;
      border: 0;
    }
    [role='alert'] {
      color: var(--pixora-error);
    }
  `,
  template: `
    <label for="photo">Choose photo</label>
    <input
      #picker
      id="photo"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      [disabled]="saving()"
      (change)="choose(picker)"
    />
    @if (chosen(); as photo) {
      <fieldset>
        <legend>New photo</legend>
        <app-photo-frame #framing [src]="photo.preview" [disabled]="saving()" />
        <button
          type="button"
          class="button"
          [disabled]="!framing.crop() || saving() || busy()"
          (click)="save(photo, framing.crop(), picker)"
        >
          Save
        </button>
        <button type="button" [disabled]="saving()" (click)="discard(picker)">Cancel</button>
      </fieldset>
    }
    @if (saving()) {
      <p role="status">Saving photo…</p>
    }
    @if (failure(); as message) {
      <p role="alert">{{ message }}</p>
    }
  `,
})
export class PhotoEditor {
  readonly #http = inject(HttpClient);
  readonly #injector = inject(Injector);

  /** Whether the page is saving something else: saving it would close the page mid-upload. */
  readonly busy = input(false);
  /** The profile with its new photo, and its new version for `If-Match`. */
  readonly saved = output<{ user: CurrentUser; etag: string | null }>();
  readonly saving = signal(false);
  protected readonly chosen = signal<Chosen | undefined>(undefined);
  protected readonly failure = signal('');
  /** Counts the choices, so that a file checked late can't replace a newer one. */
  #choice = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#choice++;
      this.#release();
    });
  }

  protected async choose(picker: HTMLInputElement) {
    const file = picker.files?.[0];
    // So that choosing the same file again is a change too.
    picker.value = '';
    if (!file) {
      return;
    }
    const choice = ++this.#choice;
    this.#release();
    this.chosen.set(undefined);
    this.failure.set('');
    let preview: string | undefined;
    let problem = 'PHOTO_UNSUPPORTED';
    try {
      const checked = await checkPhotoFile(file);
      if ('problem' in checked) {
        problem = checked.problem;
      } else {
        preview = URL.createObjectURL(file);
        await decode(preview);
        if (choice === this.#choice) {
          this.chosen.set({ file, type: checked.type, preview });
          return;
        }
      }
    } catch {
      // The file can't be read or opened.
    }
    if (preview) {
      URL.revokeObjectURL(preview);
    }
    if (choice === this.#choice) {
      this.failure.set(messageFor({ code: problem }));
    }
  }

  protected discard(picker: HTMLInputElement) {
    this.#release();
    this.chosen.set(undefined);
    this.failure.set('');
    // The button that had the focus is gone.
    afterNextRender(
      () => {
        picker.focus();
      },
      { injector: this.#injector },
    );
  }

  protected async save(
    { file, type }: Chosen,
    crop: PhotoCrop | undefined,
    picker: HTMLInputElement,
  ) {
    if (!crop) {
      return;
    }
    this.saving.set(true);
    this.failure.set('');
    try {
      const { data: upload } = await createProfilePhotoUpload({
        body: { contentType: type, size: file.size },
        throwOnError: true,
      });
      // The presigned URL is the permission: no cookies go to storage.
      await firstValueFrom(
        this.#http.put(upload.url, file, {
          headers: { 'Content-Type': type },
          credentials: 'omit',
          responseType: 'text',
        }),
      );
      const { data, response } = await setProfilePhoto({
        body: { uploadId: upload.uploadId, crop },
        throwOnError: true,
      });
      this.saved.emit({ user: data, etag: response.headers.get('ETag') });
      this.discard(picker);
    } catch (error) {
      this.failure.set(messageFor(error));
    } finally {
      this.saving.set(false);
    }
  }

  #release() {
    const photo = this.chosen();
    if (photo) {
      URL.revokeObjectURL(photo.preview);
    }
  }
}
