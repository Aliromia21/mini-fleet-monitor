import React, { useEffect, useState } from 'react';
import io from 'socket.io-client';
import axios from 'axios';
import MapComponent from './components/MapComponent';
import Login from './components/Login';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:4000';

function App() {
  const [token, setToken] = useState(localStorage.getItem('robot_token'));
  const [robots, setRobots] = useState([]);
  const [status, setStatus] = useState('Warte auf Verbindung...');

  useEffect(() => {
    if (!token) return; 

    const fetchRobots = async () => {
      try {
        // Hybrid-Ansatz: Initiale Daten über sichere REST-Route laden, danach auf WebSocket für Echtzeit-Updates wechseln
        const response = await axios.get(`${API_URL}/robots`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setRobots(response.data);
      } catch (err) {
        // Token-Validierung: Bei 401/403 wird der Nutzer automatisch abgemeldet
        console.error('Fehler beim Laden der Roboter. Token evtl. abgelaufen.', err);
        handleLogout(); 
      }
    };

    fetchRobots();

    // Token im Handshake mitschicken, damit der Server die Verbindung authentifizieren kann
    const socket = io(API_URL, {
      auth: { token }
    });

    socket.on('connect', () => {
      setStatus('Verbunden mit Server 🟢');
    });

    socket.on('positions', (data) => {
      setRobots(prev => {
        const updated = [...prev];
        data.forEach(newRobot => {
          const index = updated.findIndex(r => r.id === newRobot.id);
          if (index !== -1) {
            updated[index] = newRobot;
          } else {
            updated.push(newRobot);   
          }
        });
        return updated;
      });
    });

    socket.on('disconnect', () => {
      setStatus('Verbindung verloren 🔴');
    });

    socket.on('connect_error', (err) => {
      setStatus(`Verbindungsfehler: ${err.message} 🔴`);
    });

    socket.on('reconnect', () => {
      setStatus('Verbunden mit Server 🟢');
    });

    // Cleanup-Funktion: Verhindert Memory-Leaks und offene Socket-Verbindungen bei einem Unmount
    return () => {
      socket.disconnect();
    };
  }, [token]);

  const handleLogout = () => {
    localStorage.removeItem('robot_token');
    setToken(null);
    setRobots([]);
  };

  // ---------------- Render Logic ----------------
  
  // Bedingtes Rendering (Guard-Clause): Dashboard nur anzeigen, wenn ein Token existiert
  if (!token) {
    return <Login onLoginSuccess={(newToken) => setToken(newToken)} />;
  }

  return (
    <div style={{ padding: '20px', fontFamily: 'Arial, sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>Mini-Fleet Monitor</h1>
        <button onClick={handleLogout} style={{ padding: '8px 15px', background: '#dc3545', color: 'white', border: 'none', cursor: 'pointer' }}>
          Logout
        </button>
      </div>
      
      <p>Status: <strong>{status}</strong></p>
      
      <div style={{ display: 'flex', gap: '20px' }}>
        
        {/* Die Karte */}
        <div style={{ flex: 2 }}>
          <MapComponent robots={robots} />
        </div>

        {/* Die Seitenleiste */}
        <div style={{ flex: 1, maxHeight: '500px', overflowY: 'auto', background: '#f4f4f4', padding: '10px' }}>
          <h3>Roboter Liste ({robots.length})</h3>
          {robots.length === 0 ? <p>Lade Daten...</p> : (
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {robots.map((robot) => (
                <li key={robot.id} style={{ marginBottom: '10px', paddingBottom: '10px', borderBottom: '1px solid #ccc' }}>
                  <strong>{robot.name || `Robot ${robot.id}`}</strong><br />
                  <small>Status: {robot.status}</small><br />
                  <small>Lat: {parseFloat(robot.lat).toFixed(4)}</small><br />
                  <small>Lon: {parseFloat(robot.lon).toFixed(4)}</small>
                </li>
              ))}
            </ul>
          )}
        </div>

      </div>
    </div>
  );
}

export default App;