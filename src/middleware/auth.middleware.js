import { User } from "../models/user.model.js";
import { verifyAccessToken } from "../services/token.service.js";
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

    if (!user) {
      return res.status(401).json({
        message: "User no longer exists",
      });
    }

    req.user = {
      id: user._id.toString(),
      sessionId: decoded.sessionId ?? null,
    };

    return next();
  } catch (_error) {
    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }
});

export { protect };
