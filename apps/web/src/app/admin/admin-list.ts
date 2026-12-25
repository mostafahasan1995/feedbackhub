import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PluralPipe } from '../i18n/pipes';
import { Confirm } from '../layout/confirm';
import { Icon } from '../layout/icon';
import { KeepFocus } from '../layout/keep-focus';
import { Slide } from '../layout/slide';
import { State } from '../layout/state';
import { Choice, Option } from '../settings/choice';
import { Refusal, TextSetting } from '../settings/text-setting';
import { AdminItem, Kind, ListStore, StatusColor } from './list-store';

const COLOURS: readonly Option[] = (
  ['blue', 'amber', 'violet', 'pink', 'green', 'teal', 'grey'] satisfies StatusColor[]
).map((value) => ({ value, text: `lists.${value}` }));

const LONGEST = 24;

/** The categories or the statuses: names, order, and which of them are in use. */
@Component({
  selector: 'app-admin-list',
  imports: [Choice, Confirm, Icon, KeepFocus, PluralPipe, Slide, State, TextSetting, TranslocoPipe],
  providers: [ListStore],
  templateUrl: './admin-list.html',
})
export class AdminList {
  readonly kind = input.required<Kind>();

  protected readonly store = inject(ListStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly colours = COLOURS;
  protected readonly isStatus = computed(() => this.kind() === 'statuses');
  /** The translation key of the message under "New category". */
  protected readonly addError = signal('');
  protected readonly adding = signal(false);

  /** The id of the row that the question is about. */
  private readonly doomed = signal('');
  protected readonly deleting = signal(false);

  constructor() {
    effect(() => {
      const kind = this.kind();
      untracked(() => this.store.open(kind));
    });
  }

  protected checkName(own?: string): (name: string) => Refusal | undefined {
    return (name) => {
      const plain = (text: string) => text.normalize('NFC').toLowerCase();
      if (!name) return { text: 'lists.nameMissing' };
      if ([...name].length > LONGEST) return { text: 'lists.nameLong' };
      const used = this.store
        .shown()
        ?.some((item) => item.id !== own && plain(item.name) === plain(name));
      return used ? { text: 'lists.nameUsed' } : undefined;
    };
  }

  protected readonly checkProgress = (text: string): Refusal | undefined => {
    const progress = Number(text);
    return Number.isInteger(progress) && progress >= 0 && progress <= 100
      ? undefined
      : { text: 'lists.progressWrong' };
  };

  protected add(event: Event, field: HTMLInputElement): void {
    event.preventDefault();
    if (this.adding()) return;
    const name = field.value.trim();
    this.addError.set(this.checkName()(name)?.text ?? '');
    if (this.addError()) {
      field.focus();
      return;
    }
    const written = field.value;
    this.adding.set(true);
    this.store.add(
      { name, ...(this.isStatus() ? { color: 'grey' as const, progress: 0 } : {}) },
      (error) => {
        this.adding.set(false);
        if (error) this.addError.set('lists.notAdded');
        // Unless the admin is already writing the next one.
        else if (field.value === written) field.value = '';
      },
    );
  }

  protected move(id: string, by: 1 | -1): void {
    // From the store and not from the page, which may not have drawn the last press yet.
    const order = (this.store.shown() ?? []).map((item) => item.id);
    const to = order.indexOf(id) + by;
    if (to < 0 || to >= order.length) return;
    order.splice(to - by, 1);
    order.splice(to, 0, id);
    this.store.order(order, () => {
      // When it failed, the rows move back.
      if (this.host.contains(document.activeElement)) this.keepFocus(document.activeElement);
    });
    this.keepFocus(this.host.querySelector(`#${by < 0 ? 'up' : 'down'}-${id}`));
  }

  /** The browser takes the focus away from a row that moves. */
  private keepFocus(element: Element | null): void {
    afterNextRender(
      () => {
        let button = element as HTMLButtonElement | null;
        // At both ends of the list, one of the two buttons is off.
        if (button?.disabled) {
          const [way, row] = button.id.split(/-(.*)/);
          button = this.host.querySelector(`#${way === 'up' ? 'down' : 'up'}-${row}`);
        }
        button?.focus();
      },
      { injector: this.injector },
    );
  }

  protected ask(id: string, dialog: Confirm): void {
    this.doomed.set(id);
    dialog.open();
  }

  protected remove(dialog: Confirm): void {
    if (this.deleting()) return;
    this.deleting.set(true);
    this.store.remove(this.doomed(), () => {
      this.deleting.set(false);
      dialog.close();
    });
  }

  /** The button goes away when this is saved, so the focus moves to the name first. */
  protected makeDefault(id: string): void {
    this.store.change(id, { isDefault: true });
    this.host.querySelector<HTMLElement>(`#name-${id}`)?.focus();
  }

  protected retire({ id, isActive }: AdminItem): void {
    this.store.change(id, { isActive: !isActive }, isActive ? 'lists.retired' : 'lists.restored');
  }
}
