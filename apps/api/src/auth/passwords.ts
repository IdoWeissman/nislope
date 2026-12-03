import bcrypt from 'bcryptjs';

export const hashPassword = (plain: string) => bcrypt.hash(plain, 12);
/** False for accounts without a password (made with Google). */
export const verifyPassword = async (plain: string, hash: string | null) =>
  hash ? bcrypt.compare(plain, hash) : false;
