import { AuthProvider } from "../models/authProvider.model.js";

const createAuthProvider = (payload) => AuthProvider.create(payload);

const findAuthProviderByProviderIdentity = (provider, providerUserId) =>
  AuthProvider.findOne({ provider, providerUserId });

const findAuthProviderByUserAndProvider = (userId, provider) =>
  AuthProvider.findOne({ userId, provider });

const deleteAuthProviderByUserAndProvider = (userId, provider) =>
  AuthProvider.deleteOne({ userId, provider });

const findAuthProvidersByUserId = (userId) => AuthProvider.find({ userId });

export {
  createAuthProvider,
  deleteAuthProviderByUserAndProvider,
  findAuthProviderByProviderIdentity,
  findAuthProviderByUserAndProvider,
  findAuthProvidersByUserId,
};
