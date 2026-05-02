import bcrypt from 'bcrypt';
import mysql from 'mysql2/promise';
import * as dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const email = process.env.ADMIN_EMAIL || 'anshika123@gmail.com';
const password = process.env.ADMIN_PASSWORD || '12345678';

async function seed() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  const [existing] = await conn.query('SELECT id FROM users WHERE email = ?', [email]);
  if (Array.isArray(existing) && (existing as { id: number }[]).length > 0) {
    console.log('Admin user already exists.');
    await conn.end();
    return;
  }
  const hash = await bcrypt.hash(password, 12);
  await conn.query(
    'INSERT INTO users (email, password_hash, login_type, is_verified) VALUES (?, ?, ?, TRUE)',
    [email, hash, 'admin']
  );
  console.log('Admin user created:', email);
  await conn.end();
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
