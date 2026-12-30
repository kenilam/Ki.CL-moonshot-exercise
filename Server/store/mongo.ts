import { MongoClient, type Collection } from 'mongodb';

import type * as environment from '@/environment';
import type { Review } from 'moonshot/shared/review';
import { summarise, type Store } from './review';

type Document = Omit<Review, 'id'> & { _id: string };

const PING_TIMEOUT_MS = 2000;

/**
 * The same database as Ki.CL-core, in a collection named for this module, so
 * it sits beside the API's collections without touching them.
 */
class MongoStore implements Store {
  #client: MongoClient | null = null;
  #connecting: Promise<Collection<Document>> | null = null;
  readonly #mongodb: NonNullable<typeof environment.MONGODB>;

  constructor(mongodb: NonNullable<typeof environment.MONGODB>) {
    this.#mongodb = mongodb;
  }

  /**
   * Connects on first use. A failed connection isn't kept, so the next request
   * tries again instead of failing for as long as the instance lives.
   */
  get #reviews() {
    this.#connecting ??= this.#attempt();

    return this.#connecting;
  }

  async #attempt() {
    try {
      return await this.#connect();
    } catch (error) {
      this.#connecting = null;

      throw error;
    }
  }

  async #connect() {
    const client = await new MongoClient(this.#mongodb.uri).connect();
    const reviews = client
      .db(this.#mongodb.database)
      .collection<Document>('moonshot_reviews');

    await reviews.createIndex({ userGUID: 1, createdAt: -1 });
    this.#client = client;

    return reviews;
  }

  /**
   * Whether the primary answers. A client that has lost the primary stays
   * connected and fails every query after 30 seconds of server selection.
   * Before the first connection there is nothing to check, and the next
   * request connects fresh.
   */
  async healthy() {
    if (!this.#client) {
      return true;
    }

    try {
      await this.#client
        .db('admin')
        .command(
          { ping: 1 },
          {
            readPreference: 'primary',
            signal: AbortSignal.timeout(PING_TIMEOUT_MS),
          }
        );

      return true;
    } catch (error) {
      console.error('MongoDB primary did not answer:', error);

      return false;
    }
  }

  async create({ id, ...review }: Review) {
    await (await this.#reviews).insertOne({ _id: id, ...review });
  }

  async get(userGUID: string, id: string) {
    const document = await (await this.#reviews).findOne({ _id: id, userGUID });

    return document ? toReview(document) : null;
  }

  async list(userGUID: string, limit: number) {
    const documents = await (
      await this.#reviews
    )
      .find({ userGUID, rejection: null })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();

    return documents.map(toReview).map(summarise);
  }

  async forget(userGUID: string) {
    await (await this.#reviews).deleteMany({ userGUID });
  }

  async countSince(userGUID: string, since: Date) {
    return (await this.#reviews).countDocuments({
      createdAt: { $gte: since },
      userGUID,
    });
  }
}

const toReview = ({ _id, ...review }: Document): Review => {
  return {
    id: _id,
    ...review,
  };
};

export { MongoStore };
