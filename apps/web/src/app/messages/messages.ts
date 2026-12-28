import { Service, signal } from '@angular/core';

export interface Message {
  id: number;
  /** A translation key. */
  text: string;
}

const VISIBLE_FOR = 4200;
const AT_MOST = 3;
/** It asks the user to do something first, so only the user closes it. */
const STAYS = 'errors.signedOut';

/** Short messages at the edge of the screen. `Toasts` draws them. */
@Service()
export class Messages {
  private readonly messages = signal<readonly Message[]>([]);
  private lastId = 0;

  readonly list = this.messages.asReadonly();

  show(text: string): void {
    const message = { id: ++this.lastId, text };
    this.messages.update((list) => {
      const all = [...list.filter((m) => m.text !== text), message];
      const oldest = all.find((m) => m.text !== STAYS);
      return all.length > AT_MOST ? all.filter((m) => m !== oldest) : all;
    });
    if (text !== STAYS) setTimeout(() => this.close(message.id), VISIBLE_FOR);
  }

  close(id: number): void {
    this.messages.update((list) => list.filter((message) => message.id !== id));
  }
}
