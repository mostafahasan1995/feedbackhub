import { Me } from '../app/preferences/preferences-store';

/** The answer of `GET /api/me`. */
export const me = (own: Me['own'] = {}, more: Partial<Me> = {}): Me => ({
  id: '00000000-0000-4000-8000-000000000002',
  email: 'alice@feedbackhub.test',
  displayName: 'Alice H.',
  defaults: {
    'ui.theme': 'system',
    'ui.language': 'en',
    'list.sort': 'new',
    'list.status': null,
    'list.category': null,
    'notifications.emailOnComment': true,
  },
  own,
  ...more,
});
