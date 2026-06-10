import mongoose from "mongoose";

const authSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    userSessionId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    sessionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    refreshTokenHash: {
      type: String,
      required: true,
      trim: true,
    },

    lastSeenAt: {
      type: Date,
      default: Date.now,
      index: true,
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },

    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },

    revokedAt: {
      type: Date,
      default: null,
      index: true,
    },

    replacedBySessionId: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    versionKey: false,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id;
        delete ret._id;
        return ret;
      },
    },
  },
);

authSessionSchema.index({ userSessionId: 1, revokedAt: 1 });
authSessionSchema.index({ userId: 1, revokedAt: 1 });

const AuthSession = mongoose.model("AuthSession", authSessionSchema);

export { AuthSession };
