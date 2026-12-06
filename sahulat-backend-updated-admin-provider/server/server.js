const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const http = require("http");
const { Server } = require("socket.io");
const app = require("./app");
const connectDatabase = require("./config/db");
const { configureCloudinary } = require("./config/cloudinary");
const { allowedOrigins, getCorsOptions } = require("./config/cors");
const { initializeSockets } = require("./sockets/socketServer");

const port = process.env.PORT || 5000;

const startServer = async () => {
  try {
    if (
      typeof process.env.JWT_SECRET !== "string" ||
      process.env.JWT_SECRET.trim().length < 32
    ) {
      throw new Error("JWT_SECRET must be configured with at least 32 characters");
    }
    await connectDatabase();
    configureCloudinary();

    const httpServer = http.createServer(app);
    const io = new Server(httpServer, {
      cors: getCorsOptions()
    });

    initializeSockets(io);

    httpServer.listen(port, () => {
      console.log(`Sahulat server listening on port ${port}`);
      if (process.env.NODE_ENV !== "production") {
        console.log(`CORS allowed origins: ${allowedOrigins.join(", ")}`);
      }
    });
  } catch (error) {
    console.error(`Server startup failed: ${error.message}`);
    process.exit(1);
  }
};

startServer();
