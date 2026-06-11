import { Notification } from "../models/notification.model.js";

const createNotification = (payload, options = {}) =>
  Notification.create([payload], options).then(([notification]) => notification);

const findNotificationsByUserId = (userId, { limit = 50, unreadOnly } = {}) => {
  const filter = { userId };

  if (unreadOnly) {
    filter.readAt = null;
  }

  return Notification.find(filter).sort({ createdAt: -1 }).limit(limit);
};

const markNotificationRead = (notificationId, userId) =>
  Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { readAt: new Date() },
    { new: true },
  );

const markAllNotificationsRead = (userId) =>
  Notification.updateMany(
    { userId, readAt: null },
    { readAt: new Date() },
  );

export {
  createNotification,
  findNotificationsByUserId,
  markAllNotificationsRead,
  markNotificationRead,
};
