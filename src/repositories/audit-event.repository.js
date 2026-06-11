import { AuditEvent } from "../models/audit-event.model.js";

const createAuditEvent = (payload, options = {}) =>
  AuditEvent.create([payload], options).then(([event]) => event);

const findAuditEventsByUserId = (userId, { limit = 50, before } = {}) => {
  const filter = { userId };

  if (before) {
    filter.createdAt = { $lt: before };
  }

  return AuditEvent.find(filter).sort({ createdAt: -1 }).limit(limit);
};

export { createAuditEvent, findAuditEventsByUserId };
