import { BootstrapData } from '../bootstrap/bootstrap-data';

export type RequestStatus = Omit<BootstrapData['statuses'][number], 'isDefault'>;

/** One request, as every route of the API sends it. */
export interface FeedbackRequest {
  id: string;
  title: string;
  description: string;
  category: { id: string; name: string };
  status: RequestStatus;
  /** Null when the user was deleted. */
  author: { id: string; displayName: string } | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  voteCount: number;
  hasVoted: boolean;
  /** Visible comments only. */
  commentCount: number;
}

/** The answer of `GET /api/requests`. */
export interface RequestPage {
  items: FeedbackRequest[];
  page: number;
  pageSize: number;
  /** All requests that match, on every page. */
  total: number;
}
