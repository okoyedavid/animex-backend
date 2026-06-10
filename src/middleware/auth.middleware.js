import { User } from "../models/user.model.js";
import { verifyAccessToken } from "../services/token.service.js";
import {
  getActiveUserSessionById,
  getUserSessionIdFromAuthSessionId,
} from "../services/session.service.js";
import { asyncHandler } from "../utils/async-handler.js";

const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.split(" ")[1]
    : null;
  const cookieToken = req.cookies?.accessToken;
  const token = bearerToken ?? cookieToken;

  if (!token) {
    return res.status(401).json({
      message: "Authorization token is required",
    });
  }

  try {
    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.userId);
    const userSessionId =
      decoded.userSessionId ??
      (decoded.sessionId
        ? await getUserSessionIdFromAuthSessionId(decoded.sessionId)
        : null);

    if (!user) {
      return res.status(401).json({
        message: "User no longer exists",
      });
    }

    const userSession = userSessionId
      ? await getActiveUserSessionById(userSessionId)
      : null;

    if (!userSession) {
      return res.status(401).json({
        message: "Session no longer active",
      });
    }

    req.user = {
      id: user._id.toString(),
      sessionId: decoded.sessionId ?? null,
      userSessionId,
    };

    return next();
  } catch (_error) {
    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }
});

export { protect };
