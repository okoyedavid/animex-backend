import { User } from "../models/user.model.js";

const findUserById = (userId) => User.findById(userId);
const findUserByIdWithPassword = (userId) =>
  User.findById(userId).select("+password");

const findUserByEmail = (email) => User.findOne({ email });

const findUserByUsername = (username) => User.findOne({ username });

const createUser = (payload) => User.create(payload);

const deleteUserById = (userId) => User.findByIdAndDelete(userId);

const updateUserById = (userId, payload, options = {}) =>
  User.findByIdAndUpdate(userId, payload, {
    new: true,
    ...options,
  });

const findUserByEmailWithPassword = (email) =>
  User.findOne({ email }).select("+password");

export {
  findUserByUsername,
  createUser,
  deleteUserById,
  findUserByEmail,
  findUserById,
  updateUserById,
  findUserByIdWithPassword,
  findUserByEmailWithPassword,
};
