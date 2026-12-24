import bcrypt from "bcryptjs";

// The same cost as in the demo seed.
const ROUNDS = 10;

export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS);

export const isPassword = (password: string, hash: string) => bcrypt.compare(password, hash);
