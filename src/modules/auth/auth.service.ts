import bcrypt from 'bcryptjs';
import { AppError } from '../../core/errors/AppError';
import { signToken } from '../../core/auth/jwt';
import type { Role } from '../../core/auth/types';
import type { UserRepository } from '../users/user.repository';
import type { LoginInput, RegisterInput } from './auth.schemas';

const SALT_ROUNDS = 10;
/** Compared against when the email is unknown, so both cases take the same time. */
const DUMMY_HASH = bcrypt.hashSync('no-such-user', SALT_ROUNDS);

export class AuthService {
  constructor(private readonly users: UserRepository) {}

  private tokenFor(user: { id: string; role: string }) {
    return signToken({ id: user.id, role: user.role as Role });
  }

  async register(input: RegisterInput) {
    if (await this.users.exists({ email: input.email })) {
      throw AppError.conflict('Email is already registered');
    }
    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
    const user = await this.users.create({
      username: input.username,
      email: input.email,
      passwordHash,
    });
    return { user, token: this.tokenFor(user) };
  }

  async login(input: LoginInput) {
    const user = await this.users.findByEmailWithPassword(input.email);
    // Same message and same work for "no such user" and "wrong password", so emails can't be probed.
    const matches = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !matches) {
      throw AppError.unauthorized('Invalid email or password');
    }
    return { user, token: this.tokenFor(user) };
  }

  async me(userId: string) {
    const user = await this.users.findById(userId);
    // The token is valid but its user was deleted
    if (!user) throw AppError.unauthorized('User no longer exists');
    return user;
  }
}
