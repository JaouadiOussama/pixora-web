import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  readonly,
  type TreeValidationResult,
  validate,
} from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { type CurrentUser, type CurrentUserPatch, getCurrentUser, updateCurrentUser } from '../api';
import { Avatar } from '../shared/ui/avatar';
import { PhotoEditor } from './photo-editor';
import {
  bioRule,
  cleanText,
  countCharacters,
  displayNameRule,
  type TextProblem,
  textProblem,
} from './user-text';

type Field = 'displayName' | 'bio';

const fields: readonly Field[] = ['displayName', 'bio'];
const rules = { displayName: displayNameRule, bio: bioRule };
const messages: Record<Field, Record<TextProblem, string>> = {
  displayName: {
    TOO_LONG: 'Name can be at most 50 characters.',
    INVALID_CHARACTERS:
      "Name has a hidden character that can't be used. Try typing the name instead of pasting it.",
  },
  bio: {
    TOO_LONG: 'Bio can be at most 150 characters.',
    INVALID_CHARACTERS:
      "Bio has a hidden character that can't be used. Try typing the bio instead of pasting it.",
  },
};

const isField = (name: string): name is Field => fields.some((field) => field === name);
const isProblem = (code: string): code is TextProblem => code in messages.bio;

function check(field: Field, typed: string) {
  const problem = textProblem(cleanText(typed, rules[field]), rules[field]);
  return problem && { kind: problem, message: messages[field][problem] };
}

/** Where the signed-in user changes their photo, display name and bio (`/profile/edit`). */
@Component({
  selector: 'app-edit-profile',
  imports: [Avatar, FormField, FormRoot, PhotoEditor, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      max-width: 32rem;
      margin: 0 auto;
      padding: 2rem 1.5rem;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    label {
      font-weight: 600;
    }
    input,
    textarea {
      padding: 0.5rem;
      border: 1px solid var(--pixora-border);
      border-radius: 8px;
      font: inherit;
    }
    p {
      margin: 0;
    }
    .count {
      color: var(--pixora-muted);
      text-align: end;
    }
    .error {
      color: var(--pixora-error);
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 1.5rem;
    }
    button:not(.button) {
      font: inherit;
      cursor: pointer;
    }
  `,
  template: `
    <section>
      <h1>Edit profile</h1>
      @switch (current.status()) {
        @case ('resolved') {
          <app-avatar [username]="current.value()?.username ?? ''" [photo]="photo()?.url" />
          <app-photo-editor #editor [busy]="form().submitting()" (saved)="onPhotoSaved($event)" />
          <form [formRoot]="form">
            <label for="display-name">Display name</label>
            <input
              id="display-name"
              type="text"
              dir="auto"
              aria-describedby="display-name-error"
              [attr.aria-invalid]="errorOf('displayName') ? true : null"
              [formField]="form.displayName"
            />
            @if (errorOf('displayName'); as message) {
              <p id="display-name-error" role="alert" class="error">{{ message }}</p>
            }
            <label for="bio">Bio</label>
            <textarea
              id="bio"
              rows="4"
              dir="auto"
              aria-describedby="bio-count bio-error"
              [attr.aria-invalid]="errorOf('bio') ? true : null"
              [formField]="form.bio"
            ></textarea>
            <p id="bio-count" class="count">{{ bioCount() }}/150</p>
            @if (errorOf('bio'); as message) {
              <p id="bio-error" role="alert" class="error">{{ message }}</p>
            }
            @if (saveFailed()) {
              <p role="alert" class="error">Your changes could not be saved. Try again.</p>
            }
            <div class="actions">
              <button
                type="submit"
                class="button"
                [disabled]="form().submitting() || editor.saving()"
              >
                Save
              </button>
              @if (!form().submitting() && !editor.saving()) {
                <a [routerLink]="['/u', current.value()?.username]">Cancel</a>
              }
            </div>
          </form>
        }
        @case ('error') {
          <p role="alert" class="error">The profile could not be loaded.</p>
          <button type="button" (click)="current.reload()">Try again</button>
        }
        @default {
          <p role="status">Loading profile…</p>
        }
      }
    </section>
  `,
})
export class EditProfile {
  readonly #router = inject(Router);
  readonly #destroyRef = inject(DestroyRef);
  /** The version of the profile being edited, sent back as `If-Match`. */
  #etag = '';

  protected readonly current = resource({
    loader: async () => {
      const user = await this.#read();
      if (!user) {
        throw new Error('The profile could not be loaded.');
      }
      return user;
    },
  });

  /** Kept apart from `current`: changing that would reset what is typed in the form. */
  protected readonly photo = linkedSignal(() =>
    this.current.hasValue() ? this.current.value().photo : undefined,
  );

  readonly #model = linkedSignal(() => {
    const user = this.current.hasValue() ? this.current.value() : undefined;
    return { displayName: user?.displayName ?? '', bio: user?.bio ?? '' };
  });

  protected readonly form = form(
    this.#model,
    (path) => {
      // What is typed during a save would be lost when the page closes.
      readonly(path, { when: ({ state }) => state.submitting() });
      validate(path.displayName, ({ value }) => check('displayName', value()));
      validate(path.bio, ({ value }) => check('bio', value()));
    },
    { submission: { action: () => this.#save() } },
  );

  protected readonly bioCount = computed(() =>
    countCharacters(cleanText(this.#model().bio, bioRule)),
  );
  protected readonly saveFailed = signal(false);

  protected errorOf(field: Field): string | undefined {
    const state = this.form[field]();
    return state.touched() ? state.errors()[0]?.message : undefined;
  }

  protected onPhotoSaved({ user, etag }: { user: CurrentUser; etag: string | null }) {
    if (user.id !== this.current.value()?.id) {
      // Someone else signed in from another tab: as in `#read()`, the guard of `/` handles it.
      void this.#goTo('/');
      return;
    }
    this.photo.set(user.photo);
    this.#etag = etag ?? this.#etag;
  }

  /** Does nothing if the user has left this page, or is on the way to another one. */
  async #goTo(...commands: string[]) {
    if (!this.#destroyRef.destroyed && !this.#router.currentNavigation()) {
      await this.#router.navigate(commands);
    }
  }

  async #read() {
    const { data, response } = await getCurrentUser();
    const editing = this.current.hasValue() ? this.current.value().id : data?.id;
    if (response?.status === 401 || (data && data.id !== editing)) {
      // Signed out, or someone else signed in from another tab: the guard of `/` handles both.
      await this.#goTo('/');
      return undefined;
    }
    const etag = data && response.headers.get('ETag');
    if (!etag) {
      return undefined;
    }
    this.#etag = etag;
    return data;
  }

  async #save(): Promise<TreeValidationResult> {
    this.saveFailed.set(false);
    // Only what the user changed, so an edit made elsewhere to the other field survives.
    const body: CurrentUserPatch = {};
    for (const field of fields) {
      // Compared with what was loaded: a field that is read-only is never `dirty()`.
      const text = cleanText(this.#model()[field], rules[field]);
      if (text !== (this.current.value()?.[field] ?? '')) {
        body[field] = text || null;
      }
    }
    const { data, error, response } = await updateCurrentUser({
      body,
      headers: { 'If-Match': this.#etag },
    });
    if (data) {
      await this.#goTo('/u', data.username);
      return undefined;
    }
    // A network error has no problem body.
    const problem = error as Partial<typeof error> | null | undefined;
    const refused = (problem?.errors ?? []).flatMap(({ field, code }) =>
      isField(field) && isProblem(code)
        ? [{ kind: code, message: messages[field][code], fieldTree: this.form[field] }]
        : [],
    );
    if (refused.length) {
      return refused;
    }
    if (response?.status === 412) {
      // The profile changed since it was read: take its new version, so that saving again works.
      await this.#read();
    }
    this.saveFailed.set(true);
    return undefined;
  }
}
