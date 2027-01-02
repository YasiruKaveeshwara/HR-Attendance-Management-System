import mongoose, { type Connection } from "mongoose";

const connectionOptions = {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5000,
};

export class DatabaseConnectionError extends Error {
  constructor() {
    super("MongoDB connection failed. Check MONGODB_URI and database network access.");
    this.name = "DatabaseConnectionError";
  }
}

export class DatabaseDisconnectionError extends Error {
  constructor() {
    super("MongoDB disconnection failed.");
    this.name = "DatabaseDisconnectionError";
  }
}

let connectionPromise: Promise<Connection> | undefined;

export const connectDatabase = (uri: string): Promise<Connection> => {
  if (mongoose.connection.readyState === 1) {
    return Promise.resolve(mongoose.connection);
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = mongoose
    .connect(uri, connectionOptions)
    .then(() => mongoose.connection)
    .catch(() => {
      throw new DatabaseConnectionError();
    })
    .finally(() => {
      connectionPromise = undefined;
    });

  return connectionPromise;
};

export const disconnectDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState === 0) {
    return;
  }

  try {
    await mongoose.disconnect();
  } catch {
    throw new DatabaseDisconnectionError();
  }
};
