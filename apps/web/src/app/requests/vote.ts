import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PluralPipe } from '../i18n/pipes';
import { SHAPE } from '../layout/mark';
import { calm } from '../layout/slide';
import { FeedbackRequest } from './request';

/** The vote button: the brand shape with the number of votes. The parent changes the vote. */
@Component({
  selector: 'app-vote',
  imports: [PluralPipe, TranslocoPipe],
  template: `<button
    type="button"
    class="vote"
    [class.big]="big()"
    [attr.aria-pressed]="request().hasVoted"
    [attr.aria-label]="
      'request.upvote'
        | transloco
          : { title: request().title, votes: 'request.votes' | plural: request().voteCount }
    "
    (click)="press()"
    #button
  >
    <svg viewBox="0 0 56 64" aria-hidden="true"><path [attr.d]="shape" /></svg>
    <span #roll
      ><i>{{ request().voteCount }}</i></span
    >
  </button>`,
})
export class Vote {
  readonly request = input.required<Pick<FeedbackRequest, 'title' | 'voteCount' | 'hasVoted'>>();
  /** The size on the request page. */
  readonly big = input(false);
  /** The user wants to vote, or to take the vote back. */
  readonly toggled = output();

  protected readonly shape = SHAPE;
  private readonly injector = inject(Injector);
  private readonly button = viewChild.required<ElementRef<HTMLElement>>('button');
  private readonly roll = viewChild.required<ElementRef<HTMLElement>>('roll');

  protected press(): void {
    const { voteCount, hasVoted } = this.request();
    this.toggled.emit();
    if (calm()) return;
    afterNextRender(() => this.cheer(voteCount, hasVoted ? -1 : 1), { injector: this.injector });
  }

  /** The shape hops and the number rolls, as in the prototype's `cheer`. */
  private cheer(before: number, direction: 1 | -1): void {
    this.button().nativeElement.animate(
      [
        { transform: 'none' },
        { transform: 'translateY(-14px) scale(1.08,1.12)', offset: 0.4 },
        { transform: 'translateY(2px) scale(1.06,.92)', offset: 0.7 },
        { transform: 'none' },
      ],
      { duration: 520, easing: 'ease-out' },
    );
    const roll = this.roll().nativeElement;
    const timing: KeyframeAnimationOptions = { duration: 300, easing: 'ease-in-out' };
    roll.firstElementChild?.animate(
      [{ transform: `translateY(${120 * direction}%)` }, { transform: 'none' }],
      timing,
    );
    const old = document.createElement('i');
    old.className = 'old';
    old.textContent = `${before}`;
    roll.append(old);
    old.animate([{ transform: 'none' }, { transform: `translateY(${-120 * direction}%)` }], {
      ...timing,
      fill: 'forwards',
    }).onfinish = () => old.remove();
  }
}
