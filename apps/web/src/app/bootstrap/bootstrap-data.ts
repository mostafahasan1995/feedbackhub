import { Named } from '../i18n/pipes';

/** The answer of `GET /api/bootstrap`. The settings are already resolved for this user. */
export interface BootstrapData {
  user: { id: string; email: string; displayName: string; roles: ('user' | 'admin')[] };
  settings: {
    'comments.requireApproval': boolean;
    'ui.theme': 'system' | 'light' | 'dark';
    'ui.language': 'en' | 'ar';
    'list.sort': 'new' | 'top';
    'list.status': string | null;
    'list.category': string | null;
    'notifications.emailOnComment': boolean;
  };
  features: { similarRequests: boolean };
  categories: ({ id: string } & Named)[];
  statuses: ({
    id: string;
    color: 'blue' | 'amber' | 'violet' | 'pink' | 'green' | 'teal' | 'grey';
    /** 0 to 100, or null for "closed without work". */
    progress: number | null;
    isDefault: boolean;
  } & Named)[];
}
