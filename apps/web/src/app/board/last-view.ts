import { Service, signal } from '@angular/core';
import { Params } from '@angular/router';

/** The address of the board when it was open last, for the way back. Empty: the plain board. */
@Service()
export class LastView {
  readonly address = signal<Params>({});
}
