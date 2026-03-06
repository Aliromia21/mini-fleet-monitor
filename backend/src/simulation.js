const db = require('./db');
const { pubClient } = require('./redisClient');

function getRandomOffset() {
  return (Math.random() - 0.5) * 0.001;
}

async function startSimulation() {
  console.log('Simulation gestartet...');

  setInterval(async () => {
    try {
      const res = await db.query('SELECT * FROM robots');
      const robots = res.rows;

      if (robots.length === 0) return;

      const updates = robots.map(async (robot) => {
        const willMove = Math.random() > 0.2;

        if (willMove) {
          const newLat = parseFloat(robot.lat) + getRandomOffset();
          const newLon = parseFloat(robot.lon) + getRandomOffset();

          const updateRes = await db.query(
            `UPDATE robots SET lat = $1, lon = $2, status = 'moving', updated_at = NOW() 
             WHERE id = $3 RETURNING *`,
            [newLat, newLon, robot.id]
          );
          return updateRes.rows[0];
        } else {
          const updateRes = await db.query(
            `UPDATE robots SET status = 'idle', updated_at = NOW() 
             WHERE id = $1 RETURNING *`,
            [robot.id]
          );
          return updateRes.rows[0];
        }
      });

      const updatedRobots = await Promise.all(updates);
      await pubClient.publish('robot_updates', JSON.stringify(updatedRobots));

    } catch (err) {
      console.error('Fehler in der Simulationsschleife:', err);
    }
  }, 2000);
}

module.exports = { startSimulation };