require('dotenv').config();

const mongoose = require('mongoose');

const dbURI = process.env.MONGODB_URI || 'mongodb+srv://<user>:<pass>@cluster0.gojhesr.mongodb.net/signaling_db?retryWrites=true&w=majority';
const MAX_RETRIES = 5;
const BASE_DELAY_MS = 2000;

async function connectDB(retries = 0) {
  try {
    await mongoose.connect(dbURI, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Database connected successfully');
  } catch (error) {
    console.error('Database connection failed:', error);
    if (retries < MAX_RETRIES) {
      const delay = BASE_DELAY_MS * Math.pow(2, retries);
      console.log(`Retrying MongoDB connection in ${delay}ms (${retries + 1}/${MAX_RETRIES})`);
      await new Promise(res => setTimeout(res, delay));
      return connectDB(retries + 1);
    }
    process.exit(1);
  }
}

async function disconnectDB() {
    try {
        await mongoose.disconnect();
        console.log('Database disconnected successfully');
    } catch (error) {
        console.error('Database disconnection failed:', error);
    }
}

module.exports = { connectDB, disconnectDB, mongoose };