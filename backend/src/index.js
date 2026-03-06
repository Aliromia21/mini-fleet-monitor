require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const db = require('./db');
const { pubClient, subClient } = require('./redisClient'); 
const { startSimulation } = require('./simulation');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const auth = require('./middleware/auth');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// WebSocket-Authentifizierung via JWT
// io.use() Middleware prüft den Token bei jedem
// neuen Verbindungsversuch, bevor er akzeptiert wird.
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;

  if (!token) {
    return next(new Error('Authentifizierung fehlgeschlagen: Kein Token.'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.user = decoded;
    next();
  } catch (err) {
    return next(new Error('Authentifizierung fehlgeschlagen: Ungültiges Token.'));
  }
});

// Redis Subscriber → broadcast an alle authentifizierten Clients
subClient.subscribe('robot_updates', (message) => {
  io.emit('positions', JSON.parse(message));
});

// ─────────────────────────────────────────────
// API Endpoints
// ─────────────────────────────────────────────

// 1. Login
app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(400).json({ message: 'Ungültige E-Mail oder Passwort.' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(400).json({ message: 'Ungültige E-Mail oder Passwort.' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    res.json({ token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server Fehler' });
  }
});

// 2. GET /robots — geschützt + Redis Cache (TTL 10s)
// Redis Cache: erst Cache prüfen, bei Miss → DB abfragen und cachen
const CACHE_KEY = 'robots:all';
const CACHE_TTL = 10; // Sekunden

app.get('/robots', auth, async (req, res) => {
  try {
    const cached = await pubClient.get(CACHE_KEY);
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const result = await db.query('SELECT * FROM robots');
    const robots = result.rows;

    await pubClient.setEx(CACHE_KEY, CACHE_TTL, JSON.stringify(robots));

    res.json(robots);
  } catch (err) {
    console.error(err);
    res.status(500).send('Server Error');
  }
});

// 3. POST /robots — neuen Roboter hinzufügen
app.post('/robots', auth, async (req, res) => {
  const { name, lat, lon } = req.body;

  if (!name) {
    return res.status(400).json({ message: 'Name ist erforderlich.' });
  }

  try {
    const result = await db.query(
      `INSERT INTO robots (name, status, lat, lon) 
       VALUES ($1, 'idle', $2, $3) 
       RETURNING *`,
      [name, lat || 51.3397, lon || 12.3731]
    );

    // Cache invalidieren damit GET /robots den neuen Roboter liefert
    await pubClient.del(CACHE_KEY);

    //Broadcast: alle Clients bekommen die neue Roboterliste sofort
    const allRobots = await db.query('SELECT * FROM robots');
    await pubClient.publish('robot_updates', JSON.stringify(allRobots.rows));

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server Fehler' });
  }
});

// 4. POST /robots/:id/move — manuelle Positionsänderung
app.post('/robots/:id/move', auth, async (req, res) => {
  const { id } = req.params;

  try {
    const current = await db.query('SELECT * FROM robots WHERE id = $1', [id]);
    if (current.rows.length === 0) {
      return res.status(404).json({ message: 'Roboter nicht gefunden.' });
    }

    const robot = current.rows[0];

    const newLat = parseFloat(robot.lat) + (Math.random() - 0.5) * 0.1;
    const newLon = parseFloat(robot.lon) + (Math.random() - 0.5) * 0.1;

    const updated = await db.query(
      `UPDATE robots 
       SET lat = $1, lon = $2, status = 'moving', updated_at = NOW() 
       WHERE id = $3 
       RETURNING *`,
      [newLat, newLon, id]
    );

    // Cache invalidieren
    await pubClient.del(CACHE_KEY);

    // Update über Redis Pub/Sub an alle Clients senden
    await pubClient.publish('robot_updates', JSON.stringify([updated.rows[0]]));

    res.json(updated.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server Fehler' });
  }
});

// Server starten
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server läuft auf Port ${PORT}`);
  startSimulation();
});