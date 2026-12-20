import { Schema, model, type InferSchemaType } from 'mongoose';
import { ROLES } from '../../core/auth/types';
import { toJSONOptions } from '../../core/db/toJSON';

const userSchema = new Schema(
  {
    username: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false -> never returned by queries unless asked for explicitly
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'user', required: true },
  },
  { timestamps: true, toJSON: toJSONOptions(['passwordHash']) },
);

export type IUser = InferSchemaType<typeof userSchema>;
export const UserModel = model('User', userSchema);
