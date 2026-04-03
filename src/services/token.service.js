import crypto from "crypto";
import {
  signAccessToken as signAccessJwt,
  signRefreshToken as signRefreshJwt,
  verifyAccessToken as verifyAccessJwt,
  verifyRefreshToken as verifyRefreshJwt,
} from "../utils/jwt.js";

const buildTokenPayload = (payload) => {
  if (!payload) {
    throw new Error("Token payload is required");
  }

  if (typeof payload === "string") {
    return { userId: payload };
  }

  return {
    userId: payload.userId ?? payload.id ?? payload._id?.toString(),
    sessionId: payload.sessionId,
  };
};

const signAccessToken = (payload) => signAccessJwt(buildTokenPayload(payload));

const signRefreshToken = (payload) => signRefreshJwt(buildTokenPayload(payload));

const verifyAccessToken = (token) => verifyAccessJwt(token);

const verifyRefreshToken = (token) => verifyRefreshJwt(token);

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

const createOtpToken = () => {
  const token = crypto.randomInt(100000, 1000000).toString();

  return {
    token,
    tokenHash: hashToken(token),
  };
};

export {
  createOtpToken,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};
