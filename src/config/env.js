const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: process.env.PORT ?? "5000",
  mongoUri: process.env.MONGO_URI ?? "",
  jwtSecret: process.env.JWT_SECRET ?? "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "15m",
  refreshTokenSecret: process.env.REFRESH_TOKEN_SECRET ?? "",
  refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN ?? "7d",
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS ?? 12),
};

export { env };
