import { VerificationToken } from "../models/verificationToken.model.js";

const createVerificationToken = (payload) => VerificationToken.create(payload);

const findVerificationTokenByHash = (tokenHash) =>
  VerificationToken.findOne({ tokenHash });

const findActiveVerificationToken = (tokenHash, purpose) =>
  VerificationToken.findOne({
    tokenHash,
    purpose,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  });

const markVerificationTokenUsed = (tokenHash) =>
  VerificationToken.findOneAndUpdate(
    { tokenHash },
    { usedAt: new Date() },
    { new: true },
  );

const deleteVerificationTokensForUser = (userId, purpose) => {
  const query = {
    userId,
    usedAt: null,
  };

  if (purpose) {
    query.purpose = purpose;
  }

  return VerificationToken.deleteMany(query);
};

export {
  createVerificationToken,
  deleteVerificationTokensForUser,
  findActiveVerificationToken,
  findVerificationTokenByHash,
  markVerificationTokenUsed,
};
