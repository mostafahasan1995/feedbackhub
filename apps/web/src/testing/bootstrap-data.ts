import { BootstrapData } from '../app/bootstrap/bootstrap-data';

/** The example in docs/ai-log/T-04.md. */
export function bootstrapData(settings: Partial<BootstrapData['settings']> = {}): BootstrapData {
  return {
    user: {
      id: '00000000-0000-4000-8000-000000000002',
      email: 'alice@feedbackhub.test',
      displayName: 'Alice H.',
      roles: ['user'],
    },
    settings: {
      'comments.requireApproval': false,
      'ui.theme': 'system',
      'ui.language': 'en',
      'list.sort': 'new',
      'list.status': null,
      'list.category': null,
      'notifications.emailOnComment': true,
      ...settings,
    },
    features: { similarRequests: true },
    categories: [{ id: 'c1', name: 'Bug', nameAr: 'خطأ' }],
    statuses: [
      { id: 's1', name: 'New', nameAr: 'جديد', color: 'blue', progress: 0, isDefault: true },
    ],
  };
}
