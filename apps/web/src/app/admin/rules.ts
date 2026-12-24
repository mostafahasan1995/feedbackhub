import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { State } from '../layout/state';
import { Choice } from '../settings/choice';
import { filterOptions, languageOptions, SORTS, THEMES } from '../settings/options';
import { Switch } from '../settings/switch';
import { Refusal, TextSetting } from '../settings/text-setting';
import { AppSettings, AppSettingsStore } from './app-settings-store';

/** Each with its translation keys. */
const POLICIES = [
  { value: 'open', label: 'rules.open', text: 'rules.openText' },
  { value: 'domain_restricted', label: 'rules.domainsOnly', text: 'rules.domainsOnlyText' },
  { value: 'invite_only', label: 'rules.invited', text: 'rules.invitedText' },
] as const;

/** The same rule as in the API. */
const DOMAIN = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

/** What an admin sets for everybody. Each change is saved at once. */
@Component({
  selector: 'app-rules',
  imports: [Choice, State, Switch, TextSetting, TranslocoPipe],
  providers: [AppSettingsStore],
  templateUrl: './rules.html',
})
export class Rules {
  protected readonly store = inject(AppSettingsStore);
  protected readonly bootstrap = inject(BootstrapStore);

  protected readonly policies = POLICIES;
  protected readonly sorts = SORTS;
  protected readonly themes = THEMES;
  protected readonly languages = languageOptions(
    inject(TranslocoService).getAvailableLangs() as string[],
  );
  protected readonly statuses = computed(() =>
    filterOptions('board.anyStatus', this.bootstrap.data()?.statuses ?? []),
  );
  protected readonly categories = computed(() =>
    filterOptions('board.anyCategory', this.bootstrap.data()?.categories ?? []),
  );

  /** "Domains only" is chosen, but there is no domain yet, so nothing is saved. */
  private readonly waitsForDomain = signal(false);
  protected readonly restricted = computed(
    () => this.store.shown()?.['registration.policy'] === 'domain_restricted',
  );
  protected readonly wantsDomains = computed(() => this.restricted() || this.waitsForDomain());
  /** The one that is marked. */
  protected readonly policy = computed(() =>
    this.waitsForDomain() ? 'domain_restricted' : this.store.shown()?.['registration.policy'],
  );
  protected readonly failed = computed(
    () => !!this.store.error() || this.bootstrap.status() === 'error',
  );

  constructor() {
    this.store.load(true);
  }

  protected retry(): void {
    if (this.store.error()) this.store.retry();
    if (this.bootstrap.status() === 'error') this.bootstrap.retry();
  }

  protected save<Key extends keyof AppSettings>(key: Key, value: AppSettings[Key]): void {
    this.store.save({ [key]: value } as Partial<AppSettings>);
  }

  /** Without a domain, "domains only" would keep every new person out. */
  protected choosePolicy(policy: AppSettings['registration.policy']): void {
    const { 'registration.allowedDomains': domains = [], 'registration.policy': now } =
      this.store.shown() ?? {};
    this.waitsForDomain.set(policy === 'domain_restricted' && domains.length === 0);
    if (this.waitsForDomain() || now === policy) return;
    this.save('registration.policy', policy);
  }

  protected saveDomains(text: string): void {
    this.store.save({
      'registration.allowedDomains': split(text),
      ...(this.restricted() ? {} : { 'registration.policy': 'domain_restricted' }),
    });
  }

  protected readonly tidyDomains = (text: string): string =>
    split(text)
      .map((domain) => domain.replace(/^@/, '').toLowerCase())
      .filter((domain, index, all) => all.indexOf(domain) === index)
      .join(', ');

  protected readonly checkDomains = (text: string): Refusal | undefined => {
    const domains = split(text);
    if (domains.length === 0) return { text: 'rules.domainsEmpty' };
    const wrong = domains.find((domain) => !DOMAIN.test(domain));
    return wrong === undefined
      ? undefined
      : { text: 'rules.domainWrong', params: { domain: wrong } };
  };

  protected readonly checkLimit = (text: string): Refusal | undefined => {
    const limit = Number(text);
    const good = text !== '' && Number.isInteger(limit) && limit >= 1 && limit <= 50;
    return good ? undefined : { text: 'rules.limitWrong' };
  };
}

const split = (text: string) => text.split(/[\s,;]+/).filter(Boolean);
