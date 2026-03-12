const express = require('express')
const mongoose = require('mongoose');
const { initVAD, startCall, sendChat, joinMeeting } = require('./signaling');
const db = require('./db/index');
const path = require('path');
const http = require('http');
const WebSocket = require('ws');
const Message = require('./models/message');
const User = require('./models/user');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '../../static')));

// Database connection
if (typeof db.connectDB === 'function') db.connectDB(); else if (typeof db.connect === 'function') db.connect();

// Health endpoint
app.get('/health', (req, res) => {
    const dbState = db.mongoose && db.mongoose.connection ? db.mongoose.connection.readyState : null;
    res.json({ status: 'ok', dbState });
});

// Routes (example)
app.post('/start-call', (req, res) => {
    // placeholder - integrate signaling logic here
    startCall(req.body);
    res.send('Call started');
});

app.post('/send-chat', async (req, res) => {
    try {
        const { room, user, message } = req.body;
        if (!room || !user || !message) return res.status(400).json({ error: 'missing fields' });
        const msg = await Message.create({ room, user, text: message });
        sendChat(req.body);
        res.json({ ok: true, message: msg });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'internal error' });
    }
});

app.post('/join-meeting', async (req, res) => {
    try {
        const { room, user } = req.body;
        if (!room || !user) return res.status(400).json({ error: 'missing fields' });
        const u = await User.create({ room, name: user });
        joinMeeting(req.body);
        res.json({ ok: true, user: u });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'internal error' });
    }
});

// WebSocket signaling server (simple room relay)
const server = http.createServer(app);
// allow any ws path so we can accept /ws/<roomId>
const wss = new WebSocket.Server({ server });

const rooms = new Map(); // roomId -> Set of sockets

wss.on('connection', (socket, req) => {
    console.log('New WS connection', req.url);
    // Expect path /ws/<roomId>
    const url = req.url || '';
    const match = url.match(/^\/ws\/([^\/?#]+)/);
    const room = match ? decodeURIComponent(match[1]) : 'default';

    socket.room = room;
    if (!rooms.has(room)) rooms.set(room, new Set());
    rooms.get(room).add(socket);

    socket.on('message', async (raw) => {
        let msg;
        try { msg = JSON.parse(raw); } catch (e) { console.warn('invalid ws message', e); return; }

        // persist chat messages
        if (msg.type === 'chat' && msg.room) {
            try {
                await Message.create({ room: msg.room, user: msg.from || 'unknown', text: msg.text });
            } catch (e) {
                console.error('failed to persist chat', e);
            }
        }

        // persist join info
        if (msg.type === 'join' && msg.name) {
            try { await User.create({ room: room, name: msg.name }); } catch (e) { /* ignore */ }
        }

        // forward to other clients in same room
        const clients = rooms.get(room);
        if (clients) {
            for (const c of clients) {
                if (c !== socket && c.readyState === WebSocket.OPEN) {
                    c.send(JSON.stringify(msg));
                }
            }
        }
    });

    socket.on('close', () => {
        const s = rooms.get(room);
        if (s) {
            s.delete(socket);
            if (s.size === 0) rooms.delete(room);
        }
    });
});

// Start HTTP + WS server
server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});