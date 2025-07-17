const express = require('express');
const mongoose = require('mongoose');
const { initVAD, startCall, sendChat, joinMeeting } = require('./signaling');
const db = require('./db/index');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Database connection
db.connect();

// Routes (example)
app.post('/start-call', (req, res) => {
    startCall(req.body);
    res.send('Call started');
});

app.post('/send-chat', (req, res) => {
    sendChat(req.body);
    res.send('Chat message sent');
});

app.post('/join-meeting', (req, res) => {
    joinMeeting(req.body);
    res.send('Joined meeting');
});

// Start server
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});