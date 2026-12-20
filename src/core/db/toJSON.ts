/**
 * toJSON options shared by all schemas: exposes `id` instead of `_id`,
 * drops `__v`, and removes any fields listed in `hidden` (e.g. passwordHash).
 */
export function toJSONOptions(hidden: string[] = []) {
  return {
    virtuals: true,
    versionKey: false,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      delete ret._id;
      for (const field of hidden) delete ret[field];
      return ret;
    },
  };
}
