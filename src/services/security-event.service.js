import crypto from "crypto";

import * as auditEventRepository from "../repositories/audit-event.repository.js";
import * as notificationRepository from "../repositories/notification.repository.js";

const hashEmail = (email) => {
  if (!email) {
    return null;
  }

  return crypto
    .createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex");
};

const recordSecurityEvent = async ({
  eventType,
  category,
  outcome,
  severity = "info",
  userId = null,
  email = null,
  userSessionId = null,
  authSessionId = null,
  requestMetadata = {},
  location = {},
  reason = null,
  changes,
  metadata,
  notification = null,
  mongoSession = null,
}) => {
  const options = mongoSession ? { session: mongoSession } : {};
  const auditEvent = await auditEventRepository.createAuditEvent(
    {
      eventId: crypto.randomUUID(),
      eventType,
      category,
      outcome,
      severity,
      userId,
      emailHash: hashEmail(email),
      userSessionId,
      authSessionId,
      requestId: requestMetadata.requestId ?? null,
      ipAddress: requestMetadata.ipAddress ?? null,
      userAgent: requestMetadata.userAgent ?? null,
      deviceName: requestMetadata.deviceName ?? null,
      city: location.city ?? null,
      region: location.region ?? null,
      country: location.country ?? null,
      reason,
      changes,
      metadata,
    },
    options,
  );

  if (notification && userId) {
    await notificationRepository.createNotification(
      {
        userId,
        auditEventId: auditEvent._id,
        type: eventType,
        title: notification.title,
        message: notification.message,
        severity: notification.severity ?? severity,
      },
      options,
    );
  }

  return auditEvent;
};

const getUserAuditEvents = (userId, options) =>
  auditEventRepository.findAuditEventsByUserId(userId, options);

const getUserNotifications = (userId, options) =>
  notificationRepository.findNotificationsByUserId(userId, options);

const markNotificationRead = (notificationId, userId) =>
  notificationRepository.markNotificationRead(notificationId, userId);

const markAllNotificationsRead = (userId) =>
  notificationRepository.markAllNotificationsRead(userId);

export {
  getUserAuditEvents,
  getUserNotifications,
  hashEmail,
  markAllNotificationsRead,
  markNotificationRead,
  recordSecurityEvent,
};
