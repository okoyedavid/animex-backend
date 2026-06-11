import {
  getUserAuditEvents,
  getUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/security-event.service.js";
import { asyncHandler } from "../utils/async-handler.js";

const getMyAuditEvents = asyncHandler(async (req, res) => {
  const { limit, before } = req.validatedQuery;
  const events = await getUserAuditEvents(req.user.id, {
    limit,
    before: before ? new Date(before) : undefined,
  });

  return res.status(200).json({ data: events });
});

const getMyNotifications = asyncHandler(async (req, res) => {
  const { limit, unreadOnly } = req.validatedQuery;
  const notifications = await getUserNotifications(req.user.id, {
    limit,
    unreadOnly,
  });

  return res.status(200).json({ data: notifications });
});

const readNotification = asyncHandler(async (req, res) => {
  const notification = await markNotificationRead(
    req.validatedParams.notificationId,
    req.user.id,
  );

  if (!notification) {
    return res.status(404).json({ message: "Notification not found" });
  }

  return res.status(200).json({ data: notification });
});

const readAllNotifications = asyncHandler(async (req, res) => {
  const result = await markAllNotificationsRead(req.user.id);

  return res.status(200).json({
    message: "Notifications marked as read",
    modifiedCount: result.modifiedCount,
  });
});

export {
  getMyAuditEvents,
  getMyNotifications,
  readAllNotifications,
  readNotification,
};
