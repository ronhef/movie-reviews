import type { HydratedDocument, Model, PopulateOptions, QueryFilter, UpdateQuery } from 'mongoose';
import type { ListQuery } from '../query/listQuery';

export interface Page<D> {
  items: D[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Thin, model-agnostic data access layer. The only place that talks to Mongoose. */
export class BaseRepository<T> {
  /** `populate` lists references to replace with the document they point to, in every result. */
  constructor(
    public readonly model: Model<T>,
    private readonly populate: PopulateOptions[] = [],
  ) {}

  async findMany(query: ListQuery): Promise<Page<HydratedDocument<T>>> {
    const filter = query.filter as QueryFilter<T>;
    const [items, total] = await Promise.all([
      this.model
        .find(filter)
        // _id breaks ties: otherwise items with equal values could repeat or vanish between pages
        .sort({ ...query.sort, _id: 1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .populate(this.populate)
        .exec(),
      this.model.countDocuments(filter).exec(),
    ]);
    return {
      items: items as HydratedDocument<T>[],
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async findOne(filter: QueryFilter<T>): Promise<HydratedDocument<T> | null> {
    return (await this.model
      .findOne(filter)
      .populate(this.populate)
      .exec()) as HydratedDocument<T> | null;
  }

  async findById(id: string): Promise<HydratedDocument<T> | null> {
    return (await this.model
      .findById(id)
      .populate(this.populate)
      .exec()) as HydratedDocument<T> | null;
  }

  async exists(filter: QueryFilter<T>): Promise<boolean> {
    return (await this.model.exists(filter).exec()) !== null;
  }

  async count(filter: QueryFilter<T> = {}): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  async create(data: Record<string, unknown>): Promise<HydratedDocument<T>> {
    const doc = (await this.model.create(data as Partial<T>)) as unknown as HydratedDocument<T>;
    if (this.populate.length > 0) await this.model.populate(doc, this.populate);
    return doc;
  }

  async updateById(id: string, data: UpdateQuery<T>): Promise<HydratedDocument<T> | null> {
    return (await this.model
      .findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true })
      .populate(this.populate)
      .exec()) as HydratedDocument<T> | null;
  }

  /** Updates the first match and returns it as it is after the update. */
  async updateOne(
    filter: QueryFilter<T>,
    data: UpdateQuery<T>,
  ): Promise<HydratedDocument<T> | null> {
    return (await this.model
      .findOneAndUpdate(filter, data, { returnDocument: 'after', runValidators: true })
      .populate(this.populate)
      .exec()) as HydratedDocument<T> | null;
  }

  /** Deletes the first match and returns it. */
  async deleteOne(filter: QueryFilter<T>): Promise<HydratedDocument<T> | null> {
    return (await this.model.findOneAndDelete(filter).exec()) as HydratedDocument<T> | null;
  }

  async deleteMany(filter: QueryFilter<T>): Promise<number> {
    const result = await this.model.deleteMany(filter).exec();
    return result.deletedCount;
  }
}
