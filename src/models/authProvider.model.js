import mongoose from "mongoose";

const authProviderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    provider: {
      type: String,
      required: true,
      trim: true,
    },
    providerUserId: {
      type: String,
      required: true,
      trim: true,
    },
    providerEmail: {
      type: String,
      required: false,
      lowercase: true,
      trim: true,
    },
    linkedAt: {
      type: Date,
      default: Date.now,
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

authProviderSchema.index({ provider: 1, providerUserId: 1 }, { unique: true });
authProviderSchema.index({ userId: 1, provider: 1 }, { unique: true });

const AuthProvider = mongoose.model("AuthProvider", authProviderSchema);

export { AuthProvider };
