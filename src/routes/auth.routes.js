import { Router } from "express";
import { upload } from "../utils/multer.js";
import {
  getMe,
  redirectToGoogle,
  redirectToGitHub,
  loginWithGoogleCallback,
  loginWithGitHub,
  login,
  logout,
  refresh,
  resendEmail,
  register,
  updateUser,
  verifyEmailChange,
  getProviders,
  getMySessions,
  revokeOtherSessions,
  revokeSession,
  verifyEmail,
  changeEmail,
  resetPassword,
  disconnectProvider,
} from "../controllers/auth.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  loginSchema,
  logoutSchema,
  revokeOtherSessionsSchema,
  revokeSessionSchema,
  refreshSchema,
  changeEmailSchema,
  registerSchema,
  deleteProviderSchema,
  passwordResetSchema,
  resendEmailSchema,
  verifyEmailChangeSchema,
  verifyEmailSchema,
  updateUserSchema,
} from "../validators/auth.validator.js";

const authRouter = Router();

authRouter.post("/register", validate(registerSchema), register);
authRouter.patch(
  "/change-email",
  protect,
  validate(verifyEmailChangeSchema),
  verifyEmailChange,
);
authRouter.post(
  "/change-email",
  protect,
  validate(changeEmailSchema),
  changeEmail,
);
authRouter.post("/verify-email", validate(verifyEmailSchema), verifyEmail);
authRouter.post("/resend-email", validate(resendEmailSchema), resendEmail);
authRouter.post("/login", validate(loginSchema), login);
authRouter.get("/google", redirectToGoogle);
authRouter.get("/google/callback", loginWithGoogleCallback);
authRouter.get("/github", redirectToGitHub);
authRouter.get("/github/callback", loginWithGitHub);
authRouter.post("/refresh", validate(refreshSchema), refresh);
authRouter.post(
  "/reset-password",
  protect,
  validate(passwordResetSchema),
  resetPassword,
);

authRouter.post("/logout", validate(logoutSchema), logout);
authRouter.get("/me", protect, getMe);
authRouter.get("/me/sessions", protect, getMySessions);
authRouter.delete(
  "/me/sessions/others",
  protect,
  validate(revokeOtherSessionsSchema),
  revokeOtherSessions,
);
authRouter.delete(
  "/me/sessions/:userSessionId",
  protect,
  validate(revokeSessionSchema),
  revokeSession,
);
authRouter.patch(
  "/me",
  protect,
  upload.single("avatar"),
  validate(updateUserSchema),
  updateUser,
);
authRouter.get("/me/providers", protect, getProviders);
authRouter.delete(
  "/disconnect-provider/:provider",
  protect,
  validate(deleteProviderSchema),
  disconnectProvider,
);

export { authRouter };
