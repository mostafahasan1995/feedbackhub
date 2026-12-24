import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { showsItsOwnErrors } from '../api/api-error';
import { Loader } from '../api/loader';

export interface Invitation {
  id: string;
  /** In small letters. */
  email: string;
  createdAt: string;
  /** Null until somebody has registered with it. */
  acceptedAt: string | null;
}

const URL = '/api/admin/invitations';

/** The invitations, the newest first. */
@Service({ autoProvided: false })
export class InvitationStore extends Loader<true, Invitation[]> {
  private readonly http: HttpClient;

  constructor() {
    const http = inject(HttpClient);
    super(() => http.get<Invitation[]>(URL, { context: showsItsOwnErrors() }));
    this.http = http;
  }

  add(email: string): Observable<Invitation> {
    return this.http
      .post<Invitation>(URL, { email }, { context: showsItsOwnErrors() })
      .pipe(tap((invitation) => this.update((all) => [invitation, ...all])));
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${URL}/${id}`).pipe(tap(() => this.drop(id)));
  }

  /** Takes an invitation off the screen that is not there any more. */
  drop(id: string): void {
    this.update((all) => all.filter((invitation) => invitation.id !== id));
  }
}
