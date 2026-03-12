require('dotenv').config();

const mongoose = require('mongoose');

const dbURI = process.env.MONGODB_URI || '';
const MAX_RETRIES = 5;
const BASE_DELAY_MS = 2000;

async function connectDB(retries = 0) {
  try {
    if (!dbURI) {
      console.log('MONGODB_URI not set. Starting without database (messages and users will not be persisted).');
      return;
    }
    await mongoose.connect(dbURI, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Database connected successfully');
  } catch (error) {
    console.error('Database connection failed:', error.message || error);
    if (retries < MAX_RETRIES) {
      const delay = BASE_DELAY_MS * Math.pow(2, retries);
      console.log(`Retrying MongoDB connection in ${delay}ms (${retries + 1}/${MAX_RETRIES})`);
      await new Promise(res => setTimeout(res, delay));
      return connectDB(retries + 1);
    }
    console.log('Max MongoDB retries reached. Continuing without database (in-memory only).');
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