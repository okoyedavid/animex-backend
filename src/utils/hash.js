import bcrypt from "bcryptjs";

const hashValue = (value, saltRounds = 12) => bcrypt.hash(value, saltRounds);

const compareHash = (value, hash) => bcrypt.compare(value, hash);

export { compareHash, hashValue };
