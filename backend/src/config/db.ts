import mysql from 'mysql2/promise';

// Tuned for ~2000 concurrent users: enough connections to avoid long queue, bounded queue to fail fast under overload
const connectionLimit = parseInt(process.env.DB_POOL_SIZE || '50', 10);
const queueLimit = parseInt(process.env.DB_QUEUE_LIMIT || '200', 10);

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit,
  queueLimit,
});

export default pool;
