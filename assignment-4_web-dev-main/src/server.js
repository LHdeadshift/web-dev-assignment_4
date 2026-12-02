require('dotenv').config();
const http = require('node:http');
const { MongoClient } = require('mongodb');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { createApp } = require('./app');
const events = require('./events');

async function start() {
  const { MONGODB_URI, MONGODB_DB, JWT_SECRET, JWT_EXPIRES_IN = '1h' } = process.env;
  const port = Number(process.env.PORT || 3000);
  if (!MONGODB_URI || !MONGODB_DB || !JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET.includes('replace-with')) {
    throw new Error('Set MONGODB_URI, MONGODB_DB, and a unique JWT_SECRET of at least 32 characters in .env');
  }
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  const db = client.db(MONGODB_DB);
  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true }),
    db.collection('notes').createIndex({ userId: 1, updatedAt: -1 }),
  ]);
  const app = createApp({ db, jwtSecret: JWT_SECRET, jwtExpiresIn: JWT_EXPIRES_IN, events });
  const server = http.createServer(app);
  const io = new Server(server);
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      socket.user = jwt.verify(token, JWT_SECRET);
      return next();
    } catch { return next(new Error('Invalid or expired token')); }
  });
  io.on('connection', (socket) => {
    socket.join('chat:global');
    socket.emit('chat:system', { message: 'Connected to the global chat room' });
    socket.on('chat:message', (payload) => {
      const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
      if (!text || text.length > 500) return socket.emit('chat:error', { error: 'Message must contain 1–500 characters' });
      const message = { email: socket.user.email, text, sentAt: new Date().toISOString() };
      events.emit('chat:message', message);
      io.to('chat:global').emit('chat:message', message);
    });
  });
  server.listen(port, () => console.log(`Secure Connect running at http://localhost:${port}`));
  const close = async () => { await new Promise((resolve) => server.close(resolve)); await client.close(); process.exit(0); };
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
}

if (require.main === module) start().catch((error) => { console.error(error.message); process.exit(1); });
module.exports = { start };
