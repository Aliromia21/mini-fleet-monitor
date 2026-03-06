# Mini-Fleet Monitor für virtuelle Roboter

Eine Full-Stack-Webanwendung zur Echtzeit-Visualisierung und Verwaltung einer virtuellen Roboterflotte. Entwickelt als Coding Challenge für Security Robotics.

## Screenshots

### Login-Seite
![Login Screen](./screenshots/Login.png)

### Dashboard (Live-Map & Roboter-Liste)
![Dashboard Screen](./screenshots/Dashboard.png)

---

## Architektur

Das System folgt einer **ereignisgesteuerten Architektur (Event-Driven Architecture)**, um performante Echtzeit-Kommunikation zu gewährleisten.

Der Node.js/Express-Server fungiert als API-Gateway und bedient sowohl die REST-Endpunkte (JWT-geschützt) als auch die WebSocket-Verbindungen via Socket.IO. Eine Simulationsschleife aktualisiert alle 2 Sekunden die Positionen der Roboter in PostgreSQL und publiziert die neuen Daten über **Redis Pub/Sub**. Der WebSocket-Server abonniert diesen Channel und sendet Updates verzögerungsfrei an alle verbundenen Clients.

WebSocket-Verbindungen sind ebenfalls JWT-gesichert: Der Token wird beim Handshake übermittelt und serverseitig via `io.use()` Middleware verifiziert, bevor die Verbindung akzeptiert wird.

`GET /robots` nutzt einen **Redis-Cache mit 10s TTL**, um wiederholte Datenbankabfragen zu vermeiden. Der Cache wird automatisch invalidiert, sobald sich Roboterpositionen ändern oder ein neuer Roboter hinzugefügt wird.

Im Frontend sorgt OpenLayers mit `useRef`-Hooks dafür, dass nur die Marker-Positionen aktualisiert werden, ohne die gesamte Karte neu zu rendern. Roboter werden farblich unterschieden: **blau = moving**, **grün = idle**.

```

## Setup & Start

Die Anwendung ist vollständig containerisiert. Voraussetzung: **Docker** und **Docker Compose**.

```bash
# 1. In das Projektverzeichnis wechseln (dort wo docker-compose.yml liegt)
cd Mini-Fleet-Roboter

# 2. Anwendung starten
docker-compose up --build
```

| Service    | URL                   | Beschreibung     |
|------------|-----------------------|------------------|
| Frontend   | http://localhost:3000 | React App        |
| API        | http://localhost:4000 | REST + WebSocket |
| PostgreSQL | localhost:5432        | Datenbank        |
| Redis      | localhost:6379        | Cache + Pub/Sub  |

### Standard-Zugangsdaten
```
Email:    admin@test.com
Passwort: test123
```

---

## API-Endpunkte

| Methode | Pfad               | Beschreibung                           |
|---------|--------------------|----------------------------------------|
| `POST`  | `/auth/login`      | Login mit Email/Passwort → JWT         |
| `GET`   | `/robots`          | Alle Roboter abrufen (Redis Cache 10s) |
| `POST`  | `/robots`          | Neuen Roboter hinzufügen               |
| `POST`  | `/robots/:id/move` | Zufällige neue Position simulieren     |

### WebSocket
Verbindung: `ws://localhost:4000` (Socket.IO)

Token muss beim Verbindungsaufbau mitgegeben werden:
```javascript
const socket = io('http://localhost:4000', {
  auth: { token: 'Bearer ...' }
});
```

Eingehende Events:
```javascript
socket.on('positions', (robots) => { ... }); // alle 2s oder bei /move
```

---

## Datenmodell

```sql
users  (id, email, password_hash, created_at)
robots (id, name, status, lat, lon, updated_at)
-- status: 'idle' | 'moving'
```

---

## Simulation

Die Simulationsschleife läuft serverseitig alle **2 Sekunden** und entscheidet pro Roboter zufällig:

- **80%** → Roboter bewegt sich → neue Position, `status = 'moving'` 🔵
- **20%** → Roboter pausiert → `status = 'idle'` 🟢

Updates werden über **Redis Pub/Sub** an alle WebSocket-Clients gesendet.

---

## Projektstruktur

```
Mini-Fleet-Roboter/
├── docker-compose.yml
├── .env
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── index.js             # Express App + Socket.IO + API Endpunkte
│       ├── db.js                # PostgreSQL Pool + DB Initialisierung
│       ├── redisClient.js       # Redis pub/sub Clients
│       ├── simulation.js        # Positions-Simulation (alle 2s)
│       └── middleware/
│           └── auth.js          # JWT Middleware
└── frontend/
    ├── Dockerfile
    ├── package.json
    └── src/
        ├── App.js               # Haupt-Komponente + WebSocket + State
        └── components/
            ├── Login.js         # Login-Formular
            └── MapComponent.js  # OpenLayers Karte + farbige Marker
```

