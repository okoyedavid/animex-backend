import { User } from "../models/user.model.js";

const findUserById = (userId) => User.findById(userId);

const findUserByEmail = (email) => User.findOne({ email });

const createUser = (payload) => User.create(payload);

const updateUserById = (userId, payload, options = {}) =>
  User.findByIdAndUpdate(userId, payload, {
    new: true,
    ...options,
  });

const findUserByEmailWithPassword = (email) =>
  User.findOne({ email }).select("+password");

export {
  createUser,
  findUserByEmail,
  findUserById,
  updateUserById,
  findUserByEmailWithPassword,
};
