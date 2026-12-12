
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';

import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import type { LoginInput } from './auth.validation';

export async function loginUser(input: LoginInput) {
  const user = await prisma.users.findFirst({
    where: {
      username: input.username,
    },
  });

  // Use a generic error for unknown users and incorrect passwords.
  if (!user || !user.is_active) {
    return null;
  }

  // PHP bcrypt hashes commonly use $2y$.
  // Convert the prefix in memory; never modify the stored hash.
  const compatibleHash = user.password_hash.replace(/^\$2y\$/, '$2b$');

  const passwordMatches = await bcrypt.compare(
    input.password,
    compatibleHash
  );

  if (!passwordMatches) {
    return null;
  }

  const accessToken = jwt.sign(
    {
      username: user.username,
      role: user.role,
    },
    env.JWT_ACCESS_SECRET,
    {
      subject: String(user.id),
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    }
  );

  return {
    accessToken,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
    },
  };
}
