/** The answer of `GET /api/admin/settings` when nobody has changed anything. */
export const appSettings = (own: Record<string, unknown> = {}) => ({
  'registration.policy': 'open',
  'registration.allowedDomains': [],
  'comments.requireApproval': false,
  'submissions.maxPerDay': 10,
  'features.similarRequests': true,
  'ui.theme': 'system',
  'ui.language': 'en',
  'list.sort': 'new',
  'list.status': null,
  'list.category': null,
  'notifications.emailOnComment': true,
  ...own,
});
