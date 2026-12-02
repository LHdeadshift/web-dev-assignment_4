const express = require('express');
const bcrypt = require('bcrypt');
const { ObjectId } = require('mongodb');
const path = require('node:path');
const { createAuth } = require('./auth');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_ROUNDS = 12;

function createApp({ db, jwtSecret, jwtExpiresIn, events }) {
  const app = express();
  const users = db.collection('users');
  const notes = db.collection('notes');
  const { issueToken, requireAuth, requireRole } = createAuth({ secret: jwtSecret, expiresIn: jwtExpiresIn });
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  app.post('/api/auth/signup', async (req, res, next) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = req.body?.password;
      if (!EMAIL_RE.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email' });
      if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
        return res.status(400).json({ error: 'Password must contain 8–72 characters' });
      }
      if (await users.findOne({ email })) return res.status(409).json({ error: 'Email is already registered' });
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      const user = { email, passwordHash, role: 'user', createdAt: new Date() };
      const result = await users.insertOne(user);
      user._id = result.insertedId;
      events.emit('user:registered', { userId: user._id.toString(), email });
      return res.status(201).json({ user: publicUser(user), token: issueToken(user) });
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ error: 'Email is already registered' });
      return next(error);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = req.body?.password;
      const user = await users.findOne({ email });
      // Always compare against a hash, including unknown accounts, to reduce account enumeration timing clues.
      const hash = user?.passwordHash || '$2b$12$C6UzMDM.H6dfI/f/IKcEe.0wVQ9Q4QdmGJ0xqPEx78A4vJNTz5vW';
      const valid = typeof password === 'string' && password.length <= 72 && await bcrypt.compare(password, hash);
      if (!user || !valid) return res.status(401).json({ error: 'Invalid email or password' });
      return res.json({ user: publicUser(user), token: issueToken(user) });
    } catch (error) { return next(error); }
  });

  app.get('/api/me', requireAuth, async (req, res, next) => {
    try {
      const user = await users.findOne({ _id: new ObjectId(req.auth.sub) }, { projection: { passwordHash: 0 } });
      if (!user) return res.status(401).json({ error: 'User no longer exists' });
      return res.json({ user: publicUser(user) });
    } catch (error) { return next(error); }
  });

  app.get('/api/admin/users', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const allUsers = await users.find({}, { projection: { passwordHash: 0 } }).sort({ createdAt: 1 }).toArray();
      return res.json({ users: allUsers.map(publicUser) });
    } catch (error) { return next(error); }
  });

  app.use('/api/notes', requireAuth);
  app.get('/api/notes', async (req, res, next) => {
    try {
      const result = await notes.find({ userId: req.auth.sub }).sort({ updatedAt: -1 }).toArray();
      return res.json({ notes: result });
    } catch (error) { return next(error); }
  });
  app.post('/api/notes', async (req, res, next) => {
    try {
      const { title, content = '' } = req.body || {};
      if (!validNote(title, content)) return res.status(400).json({ error: 'Title (1–120 chars) and content (up to 10,000 chars) are required' });
      const now = new Date();
      const note = { userId: req.auth.sub, title: title.trim(), content, createdAt: now, updatedAt: now };
      const inserted = await notes.insertOne(note);
      note._id = inserted.insertedId;
      events.emit('note:created', { userId: req.auth.sub, noteId: note._id.toString() });
      return res.status(201).json({ note });
    } catch (error) { return next(error); }
  });
  app.patch('/api/notes/:id', async (req, res, next) => {
    try {
      if (!ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Note not found' });
      const existing = await notes.findOne({ _id: new ObjectId(req.params.id), userId: req.auth.sub });
      if (!existing) return res.status(404).json({ error: 'Note not found' });
      const title = req.body?.title ?? existing.title;
      const content = req.body?.content ?? existing.content;
      if (!validNote(title, content)) return res.status(400).json({ error: 'Title (1–120 chars) and content (up to 10,000 chars) are required' });
      const updated = { ...existing, title: title.trim(), content, updatedAt: new Date() };
      await notes.replaceOne({ _id: existing._id, userId: req.auth.sub }, updated);
      events.emit('note:updated', { userId: req.auth.sub, noteId: existing._id.toString() });
      return res.json({ note: updated });
    } catch (error) { return next(error); }
  });
  app.delete('/api/notes/:id', async (req, res, next) => {
    try {
      if (!ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Note not found' });
      const result = await notes.deleteOne({ _id: new ObjectId(req.params.id), userId: req.auth.sub });
      if (!result.deletedCount) return res.status(404).json({ error: 'Note not found' });
      events.emit('note:deleted', { userId: req.auth.sub, noteId: req.params.id });
      return res.status(204).end();
    } catch (error) { return next(error); }
  });

  app.use((error, req, res, next) => {
    console.error('[error]', error.message);
    if (res.headersSent) return next(error);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

function validNote(title, content) {
  return typeof title === 'string' && title.trim().length > 0 && title.trim().length <= 120
    && typeof content === 'string' && content.length <= 10000;
}
function publicUser(user) {
  return { id: user._id.toString(), email: user.email, role: user.role, createdAt: user.createdAt };
}

module.exports = { createApp };
