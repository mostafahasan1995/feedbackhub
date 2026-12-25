import { HttpClient } from '@angular/common/http';
import { computed, inject, Service } from '@angular/core';
import { showsItsOwnErrors } from '../api/api-error';
import { BootstrapData } from '../bootstrap/bootstrap-data';
import { SettingsStore } from '../settings/settings-store';

/** The answer of `GET /api/admin/settings`: the app's own values, without anybody's choice. */
export type AppSettings = BootstrapData['settings'] & {
  'registration.policy': 'open' | 'domain_restricted' | 'invite_only';
  'registration.allowedDomains': string[];
  'comments.requireApproval': boolean;
  'submissions.maxPerDay': number;
  'features.similarRequests': boolean;
};

const URL = '/api/admin/settings';

/** The rules of the app. It lives as long as the page. */
@Service({ autoProvided: false })
export class AppSettingsStore extends SettingsStore<AppSettings, AppSettings> {
  /** As if everything on its way were saved. */
  readonly shown = computed(() => {
    const saved = this.value();
    return saved && { ...saved, ...this.onTheirWay() };
  });

  constructor() {
    const http = inject(HttpClient);
    super(
      () => http.get<AppSettings>(URL, { context: showsItsOwnErrors() }),
      (change) => http.patch<AppSettings>(URL, change),
    );
  }
}
