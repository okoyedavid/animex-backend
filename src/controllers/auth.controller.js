import * as sessionService from "../services/session.service.js";
import * as tokenService from "../services/token.service.js";
import * as verificationTokenRepository from "../repositories/verificationToken.repository.js";
import * as userRepository from "../repositories/user.repository.js";
import * as hashService from "../utils/hash.js";
import { createAuthService } from "../services/auth.service.js";
import { clearAuthCookies, setAuthCookies } from "../utils/cookie.js";
import { asyncHandler } from "../utils/async-handler.js";

const authService = createAuthService({
  userRepository,
  verificationTokenRepository,
  tokenService,
  sessionService,
  hashService,
});

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.validatedBody;
  const { user, verificationOtp } = await authService.registerUser({
    name,
    email,
    password,
  });

  return res.status(201).json({
    message: "User registered successfully",
    user,
    verificationOtp,
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;
  const { user, accessToken, refreshToken } = await authService.loginUser({
    email,
    password,
  });

  setAuthCookies(res, { accessToken, refreshToken });

  return res.status(200).json({
    message: "Login successful",
    user,
  });
});

const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  const { accessToken, refreshToken: newRefreshToken } =
    await authService.refreshUserSession({
      refreshToken,
    });

  setAuthCookies(res, {
    accessToken,
    refreshToken: newRefreshToken,
  });

  return res.status(200).json({
    message: "Session refreshed successfully",
  });
});

const logout = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;

  if (refreshToken) {
    await authService.logoutUser({ refreshToken });
  }

  clearAuthCookies(res);

  return res.status(200).json({
    message: "Logout successful",
  });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await userRepository.findUserById(req.user.id);

  return res.status(200).json({
    user,
  });
});

export { getMe, login, logout, refresh, register };
