import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import {
  centredSquare,
  maxZoom,
  moveSquare,
  type PhotoSize,
  type Square,
  toCrop,
  zoomSquare,
} from './crop';

/** How far one press of an arrow key moves the photo, as a part of the frame. */
const keyStep = 0.05;
const arrows = new Map([
  ['ArrowLeft', [-keyStep, 0]],
  ['ArrowRight', [keyStep, 0]],
  ['ArrowUp', [0, -keyStep]],
  ['ArrowDown', [0, keyStep]],
]);

/** A square frame in which the user moves and zooms a photo. */
@Component({
  selector: 'app-photo-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      width: 16rem;
      max-width: 100%;
    }
    .frame {
      position: relative;
      aspect-ratio: 1;
      overflow: hidden;
      cursor: grab;
      /* A drag moves the photo, not the page. */
      touch-action: none;
      user-select: none;
    }
    img {
      position: absolute;
      width: 100%;
      max-width: none;
    }
    p {
      margin: 0;
      color: var(--pixora-muted);
    }
  `,
  template: `
    <div
      #frame
      class="frame"
      role="application"
      tabindex="0"
      aria-label="Photo position"
      aria-describedby="frame-help"
      [attr.aria-disabled]="disabled()"
      (keydown)="press($event)"
      (pointerdown)="grab($event, frame)"
      (pointermove)="drag($event, frame)"
      (pointerup)="release($event)"
      (pointercancel)="release($event)"
      (lostpointercapture)="release($event)"
    >
      <img
        #image
        alt="New photo preview"
        draggable="false"
        [src]="src()"
        [style.width.%]="place()?.width"
        [style.height.%]="place()?.height"
        [style.left.%]="place()?.left"
        [style.top.%]="place()?.top"
        (load)="loaded(image)"
      />
    </div>
    <p id="frame-help">Drag the photo, or use the arrow keys, to move it.</p>
    <label for="zoom">Zoom</label>
    <input
      #slider
      id="zoom"
      type="range"
      min="1"
      [max]="maxZoom"
      step="0.05"
      [value]="zoom()"
      [disabled]="disabled()"
      (input)="zoomTo(slider.valueAsNumber)"
    />
  `,
})
export class PhotoFrame {
  readonly src = input.required<string>();
  /** Holds the frame still. */
  readonly disabled = input(false);

  /** The photo's size and the square in the frame, once the photo has loaded. */
  readonly #framed = linkedSignal<string, { photo: PhotoSize; square: Square } | undefined>({
    source: this.src,
    computation: () => undefined,
  });

  /** What the frame shows, in whole pixels of the upright photo. */
  readonly crop = computed(() => {
    const framed = this.#framed();
    return framed && toCrop(framed.square);
  });

  protected readonly maxZoom = maxZoom;
  protected readonly zoom = computed(() => {
    const framed = this.#framed();
    return framed ? Math.min(framed.photo.width, framed.photo.height) / framed.square.size : 1;
  });

  /** Where the photo is drawn, in percent of the frame, so that the frame shows exactly `crop`. */
  protected readonly place = computed(() => {
    const framed = this.#framed();
    if (!framed) {
      return undefined;
    }
    const { x, y, size } = toCrop(framed.square);
    const percent = (pixels: number) => (pixels / size) * 100;
    return {
      width: percent(framed.photo.width),
      height: percent(framed.photo.height),
      left: percent(-x),
      top: percent(-y),
    };
  });

  /** The pointer that is dragging, and where it was last. */
  #pointer?: { id: number; x: number; y: number };

  /** A browser loads a photo upright, so these are the pixels the server crops. */
  protected loaded({ naturalWidth, naturalHeight }: HTMLImageElement) {
    const photo = { width: naturalWidth, height: naturalHeight };
    this.#framed.set({ photo, square: centredSquare(photo) });
  }

  protected grab(event: PointerEvent, frame: HTMLElement) {
    // A second finger, or another mouse button, doesn't take over.
    if (this.#pointer || event.button !== 0) {
      return;
    }
    // So that the drag goes on outside the frame.
    frame.setPointerCapture(event.pointerId);
    this.#pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  protected drag({ pointerId, clientX, clientY }: PointerEvent, frame: HTMLElement) {
    const last = this.#pointer;
    if (last?.id !== pointerId) {
      return;
    }
    this.#pointer = { id: pointerId, x: clientX, y: clientY };
    this.#move((clientX - last.x) / frame.clientWidth, (clientY - last.y) / frame.clientWidth);
  }

  protected release({ pointerId }: PointerEvent) {
    if (this.#pointer?.id === pointerId) {
      this.#pointer = undefined;
    }
  }

  protected press(event: KeyboardEvent) {
    const move = arrows.get(event.key);
    // With a modifier it is the browser's shortcut, such as Back.
    if (!move || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    // Or the page scrolls.
    event.preventDefault();
    const [right = 0, down = 0] = move;
    this.#move(right, down);
  }

  protected zoomTo(zoom: number) {
    this.#change((photo, square) => zoomSquare(photo, square, zoom));
  }

  /** Moves the photo by parts of the frame: the square goes the other way over the photo. */
  #move(right: number, down: number) {
    this.#change((photo, square) =>
      moveSquare(photo, square, -right * square.size, -down * square.size),
    );
  }

  #change(to: (photo: PhotoSize, square: Square) => Square) {
    if (!this.disabled()) {
      this.#framed.update(
        (framed) => framed && { photo: framed.photo, square: to(framed.photo, framed.square) },
      );
    }
  }
}
