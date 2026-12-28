import { CommentPage, RequestComment } from '../app/request-page/comment-store';
import { FeedbackRequest, RequestPage } from '../app/requests/request';

export const ALICE = { id: '00000000-0000-4000-8000-000000000002', displayName: 'Alice H.' };
export const BOB = { id: '00000000-0000-4000-8000-000000000003', displayName: 'Bob Miller' };

/** Bob's request, as the API sends it to alice. */
export function feedbackRequest(own: Partial<FeedbackRequest> = {}): FeedbackRequest {
  return {
    id: 'r1',
    title: 'Dark mode for the reports',
    description: 'The reports are hard on the eyes in the evening.',
    category: { id: 'c1', name: 'Bug', nameAr: 'خطأ' },
    status: { id: 's1', name: 'New', nameAr: 'جديد', color: 'blue', progress: 0 },
    author: BOB,
    pinned: false,
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date().toISOString(),
    voteCount: 2,
    hasVoted: false,
    commentCount: 1,
    ...own,
  };
}

/** Bob's comment, as the API sends it. */
export function comment(own: Partial<RequestComment> = {}): RequestComment {
  return {
    id: 'k1',
    body: 'A comment',
    status: 'visible',
    author: BOB,
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    edited: false,
    ...own,
  };
}

/** The answer for these comments. Without `own` they are all there are. */
export function commentPage(items: RequestComment[], own: Partial<CommentPage> = {}): CommentPage {
  return { items, total: items.length, next: null, ...own };
}

/** `count` requests r1, r2, … */
export const manyRequests = (count: number, own: Partial<FeedbackRequest> = {}) =>
  Array.from({ length: count }, (_, index) =>
    feedbackRequest({ id: `r${index + 1}`, title: `Request number ${index + 1}`, ...own }),
  );

export function requestPage(items: FeedbackRequest[], own: Partial<RequestPage> = {}): RequestPage {
  return { items, page: 1, pageSize: 10, total: items.length, ...own };
}
