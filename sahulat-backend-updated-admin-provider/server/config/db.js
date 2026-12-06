const mongoose = require("mongoose");

const connectDatabase = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error("MONGO_URI is required");
  }

  await mongoose.connect(mongoUri, {
    dbName: "sahulat_app"
  });

  console.log("MongoDB connected to sahulat_app");
};

module.exports = connectDatabase;
