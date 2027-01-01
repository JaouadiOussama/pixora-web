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

/** The largest centred square, in pixels of the upright image, which is how a browser loads it. */
function centredSquare({ naturalWidth, naturalHeight }: HTMLImageElement): PhotoCrop {
  const size = Math.min(naturalWidth, naturalHeight);
  return {
    x: Math.floor((naturalWidth - size) / 2),
    y: Math.floor((naturalHeight - size) / 2),
    size,
  };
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
  /** Known once the browser has loaded the preview. */
  crop?: PhotoCrop;
}

/** Chooses a new profile photo, shows the square that will be kept, and saves it. */
@Component({
  selector: 'app-photo-editor',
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
    img {
      width: 16rem;
      max-width: 100%;
      aspect-ratio: 1;
      object-fit: cover;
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
        <img #preview [src]="photo.preview" alt="New photo preview" (load)="loaded(preview)" />
        <button
          type="button"
          class="button"
          [disabled]="!photo.crop || saving() || busy()"
          (click)="save(photo, picker)"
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

  protected loaded(preview: HTMLImageElement) {
    this.chosen.update((photo) => photo && { ...photo, crop: centredSquare(preview) });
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

  protected async save({ file, type, crop }: Chosen, picker: HTMLInputElement) {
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
