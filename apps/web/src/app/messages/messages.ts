import { Service, signal } from '@angular/core';

export interface Message {
  id: number;
  /** A translation key. */
  text: string;
}

const VISIBLE_FOR = 4200;
const AT_MOST = 3;

/** Short messages at the edge of the screen. `Toasts` draws them. */
@Service()
export class Messages {
  private readonly messages = signal<readonly Message[]>([]);
  private lastId = 0;

  readonly list = this.messages.asReadonly();

  show(text: string): void {
    const message = { id: ++this.lastId, text };
    this.messages.update((list) =>
      [...list.filter((m) => m.text !== text), message].slice(-AT_MOST),
    );
    setTimeout(() => this.close(message.id), VISIBLE_FOR);
  }

  close(id: number): void {
    this.messages.update((list) => list.filter((message) => message.id !== id));
  }
}
