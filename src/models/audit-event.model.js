import mongoose from "mongoose";

const auditEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true, trim: true },
    eventType: { type: String, required: true, trim: true, index: true },
    category: {
      type: String,
      required: true,
      enum: ["authentication", "account", "session", "security"],
      index: true,
    },
    outcome: {
      type: String,
      required: true,
      enum: ["success", "failure", "blocked"],
      index: true,
    },
    severity: {
      type: String,
      required: true,
      enum: ["info", "warning", "critical"],
      default: "info",
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    emailHash: { type: String, default: null, index: true },
    userSessionId: { type: String, default: null, index: true },
    authSessionId: { type: String, default: null },
    requestId: { type: String, default: null, index: true },
    ipAddress: { type: String, default: null, index: true },
    userAgent: { type: String, default: null },
    deviceName: { type: String, default: null },
    city: { type: String, default: null },
    region: { type: String, default: null },
    country: { type: String, default: null },
    reason: { type: String, default: null },
    changes: {
      fields: { type: [String], default: undefined },
      before: { type: mongoose.Schema.Types.Mixed, default: undefined },
      after: { type: mongoose.Schema.Types.Mixed, default: undefined },
    },
    metadata: { type: mongoose.Schema.Types.Mixed, default: undefined },
    createdAt: { type: Date, default: Date.now, immutable: true, index: true },
  },
  { versionKey: false },
);

auditEventSchema.index({ userId: 1, createdAt: -1 });
auditEventSchema.index({ emailHash: 1, createdAt: -1 });
auditEventSchema.index({ ipAddress: 1, createdAt: -1 });
auditEventSchema.index({ eventType: 1, createdAt: -1 });

const AuditEvent = mongoose.model("AuditEvent", auditEventSchema);

export { AuditEvent };
