// Load environment variables from the .env file in this server directory.
// Using an absolute path avoids issues caused by the PowerShell working directory.
const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");

const envPath = path.join(__dirname, ".env");

if (fs.existsSync(envPath)) {
  const envResult = dotenv.config({
    path: envPath,
    override: true,
    quiet: true,
  });

  if (envResult.error) {
    throw new Error(`Could not load .env file: ${envResult.error.message}`);
  }
} else {
  console.warn(`No .env file found at: ${envPath}`);
}

const http = require("http");
const { Server } = require("socket.io");

const app = require("./app");
const connectDatabase = require("./config/db");
const { configureCloudinary } = require("./config/cloudinary");
const { getCorsOptions } = require("./config/cors");
const { initializeSockets } = require("./sockets/socketServer");

const port = process.env.PORT || 5000;

// Validate required configuration before starting the application.
const validateEnvironment = () => {
  const jwtSecret = process.env.JWT_SECRET;

  if (typeof jwtSecret !== "string" || jwtSecret.trim().length < 32) {
    throw new Error(
      "JWT_SECRET is missing or too short. " +
        "Set it in server/.env with at least 32 non-whitespace characters.",
    );
  }

  if (!process.env.MONGO_URI || !process.env.MONGO_URI.trim()) {
    throw new Error(
      "MONGO_URI is missing. Configure your MongoDB connection in server/.env.",
    );
  }
};

const startServer = async () => {
  try {
    validateEnvironment();

    console.log("Environment configuration validated.");

    // Connect to MongoDB before accepting requests.
    await connectDatabase();

    // Configure Cloudinary if its credentials are provided.
    configureCloudinary();

    const httpServer = http.createServer(app);

    const io = new Server(httpServer, {
      cors: getCorsOptions(),
    });

    // Initialize authenticated Socket.IO events.
    initializeSockets(io);

    httpServer.listen(port, () => {
      console.log(`Sahulat server listening on port ${port}`);
    });
  } catch (error) {
    console.error(`Server startup failed: ${error.message}`);
    process.exit(1);
  }
};

startServer();
