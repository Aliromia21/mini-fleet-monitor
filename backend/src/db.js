const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Unerwarteter Fehler im PostgreSQL Client', err);
  process.exit(-1);
});

// Funktion zum Initialisieren der Datenbank
const initDB = async () => {
  const client = await pool.connect();
  try {
    console.log('Prüfe Datenbank-Tabellen...');
    
    // Tabelle Users erstellen
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Dummy-Admin einfügen 
    const userRes = await client.query('SELECT COUNT(*) FROM users');
    if (parseInt(userRes.rows[0].count) === 0) {
      console.log('Erstelle Standard-Benutzer (admin@test.com)...');
      const bcrypt = require('bcryptjs');
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash('test123', salt); 

      await client.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2)',
        ['admin@test.com', hashedPassword]
      );
    }

    // 2. Tabelle Robots
    await client.query(`
      CREATE TABLE IF NOT EXISTS robots (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        status VARCHAR(50) DEFAULT 'idle',
        lat DECIMAL(10, 6) NOT NULL,
        lon DECIMAL(10, 6) NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. Dummy-Daten einfügen 
    const res = await client.query('SELECT COUNT(*) FROM robots');
    if (parseInt(res.rows[0].count) === 0) {
      console.log('Füge Satelliten/Überwachungs-Einheiten hinzu...');
      await client.query(`
        INSERT INTO robots (name, status, lat, lon) VALUES
        ('Robot Zeus', 'moving', 51.3397, 12.3731),
        ('Robot Astro', 'moving', 51.3450, 12.3800),
        ('Robot Atlas', 'idle', 51.3300, 12.3600);
      `);
    }
    
    console.log('Datenbank erfolgreich initialisiert.');
  } catch (err) {
    console.error('Fehler bei der DB-Initialisierung:', err);
  } finally {
    client.release();
  }
};


initDB();

module.exports = pool;