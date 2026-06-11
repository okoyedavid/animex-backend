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
import {
  getMyAuditEvents,
  getMyNotifications,
  readAllNotifications,
  readNotification,
} from "../controllers/security.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  emailDeliveryLimiter,
  loginIdentityLimiter,
  loginIpLimiter,
  otpLimiter,
  refreshLimiter,
  sensitiveActionLimiter,
} from "../middleware/rate-limit.middleware.js";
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
import {
  listSecurityRecordsSchema,
  readAllNotificationsSchema,
  readNotificationSchema,
} from "../validators/security.validator.js";

const authRouter = Router();

authRouter.post("/register", validate(registerSchema), register);
authRouter.patch(
  "/change-email",
  protect,
  otpLimiter,
  validate(verifyEmailChangeSchema),
  verifyEmailChange,
);
authRouter.post(
  "/change-email",
  protect,
  emailDeliveryLimiter,
  validate(changeEmailSchema),
  changeEmail,
);
authRouter.post(
  "/verify-email",
  otpLimiter,
  validate(verifyEmailSchema),
  verifyEmail,
);
authRouter.post(
  "/resend-email",
  emailDeliveryLimiter,
  validate(resendEmailSchema),
  resendEmail,
);
authRouter.post(
  "/login",
  loginIpLimiter,
  loginIdentityLimiter,
  validate(loginSchema),
  login,
);
authRouter.get("/google", redirectToGoogle);
authRouter.get("/google/callback", loginWithGoogleCallback);
authRouter.get("/github", redirectToGitHub);
authRouter.get("/github/callback", loginWithGitHub);
authRouter.post("/refresh", refreshLimiter, validate(refreshSchema), refresh);
authRouter.post(
  "/reset-password",
  protect,
  sensitiveActionLimiter,
  validate(passwordResetSchema),
  resetPassword,
);

authRouter.post("/logout", validate(logoutSchema), logout);
authRouter.get("/me", protect, getMe);
authRouter.get("/me/sessions", protect, getMySessions);
authRouter.get(
  "/me/audit-events",
  protect,
  validate(listSecurityRecordsSchema),
  getMyAuditEvents,
);
authRouter.get(
  "/me/notifications",
  protect,
  validate(listSecurityRecordsSchema),
  getMyNotifications,
);
authRouter.patch(
  "/me/notifications/read-all",
  protect,
  validate(readAllNotificationsSchema),
  readAllNotifications,
);
authRouter.patch(
  "/me/notifications/:notificationId/read",
  protect,
  validate(readNotificationSchema),
  readNotification,
);
authRouter.delete(
  "/me/sessions",
  protect,
  sensitiveActionLimiter,
  validate(revokeOtherSessionsSchema),
  revokeOtherSessions,
);
authRouter.delete(
  "/me/sessions/:userSessionId",
  protect,
  sensitiveActionLimiter,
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
