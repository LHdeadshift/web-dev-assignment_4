const { EventEmitter } = require('node:events');

// A single application event bus demonstrates Node's built-in EventEmitter.
const appEvents = new EventEmitter();
appEvents.on('user:registered', ({ email }) => console.log(`[event] user:registered ${email}`));
appEvents.on('note:created', ({ userId, noteId }) => console.log(`[event] note:created user=${userId} note=${noteId}`));
appEvents.on('note:updated', ({ userId, noteId }) => console.log(`[event] note:updated user=${userId} note=${noteId}`));
appEvents.on('note:deleted', ({ userId, noteId }) => console.log(`[event] note:deleted user=${userId} note=${noteId}`));
appEvents.on('chat:message', ({ email, text }) => console.log(`[event] chat:message ${email}: ${text}`));

module.exports = appEvents;
