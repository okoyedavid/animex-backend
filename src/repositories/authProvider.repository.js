import { AuthProvider } from "../models/authProvider.model.js";

const createAuthProvider = (payload) => AuthProvider.create(payload);

const findAuthProviderByProviderIdentity = (provider, providerUserId) =>
  AuthProvider.findOne({ provider, providerUserId });

const findAuthProvidersByUserId = (userId) => AuthProvider.find({ userId });

export {
  createAuthProvider,
  findAuthProviderByProviderIdentity,
  findAuthProvidersByUserId,
};
