import type { Review, Summary } from 'moonshot/shared/review';

interface Store {
  create(review: Review): Promise<void>;
  get(userGUID: string, id: string): Promise<Review | null>;
  list(userGUID: string, limit: number): Promise<Summary[]>;
  countSince(userGUID: string, since: Date): Promise<number>;
  /** Deletes every review of a deleted account. */
  forget(userGUID: string): Promise<void>;
  /** Whether the store can still answer, for the health check. */
  healthy(): Promise<boolean>;
}

const summarise = ({ id, kind, createdAt, text, edits }: Review): Summary => {
  return {
    createdAt,
    editCount: edits.length,
    excerpt: text.slice(0, 120),
    id,
    kind,
  };
};

export { summarise };
export type { Store };
