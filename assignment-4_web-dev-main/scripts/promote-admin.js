require('dotenv').config();
const { MongoClient } = require('mongodb');

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Usage: node scripts/promote-admin.js user@example.com');
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    await client.connect();
    const result = await client.db(process.env.MONGODB_DB).collection('users').updateOne({ email }, { $set: { role: 'admin' } });
    if (!result.matchedCount) throw new Error(`No account found for ${email}; sign up first`);
    console.log(`Promoted ${email} to admin. Log in again to receive an admin token.`);
  } finally { await client.close(); }
}
main().catch((error) => { console.error(error.message); process.exit(1); });
