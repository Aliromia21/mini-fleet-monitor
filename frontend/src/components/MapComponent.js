import React, { useEffect, useRef } from 'react';
import 'ol/ol.css';
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import OSM from 'ol/source/OSM';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import { fromLonLat } from 'ol/proj';
import { Circle as CircleStyle, Fill, Stroke, Style, Text } from 'ol/style';

//Stil je nach Status: moving = blau, idle = grün — mit Name als Label
const createStyle = (robot) => {
  const isMoving = robot.status === 'moving';
  const color = isMoving ? '#007bff' : '#28a745';

  return new Style({
    image: new CircleStyle({
      radius: 8,
      fill: new Fill({ color }),
      stroke: new Stroke({ color: 'white', width: 2 }),
    }),
    text: new Text({
      text: robot.name || `Robot ${robot.id}`,
      font: 'bold 11px Arial',
      offsetY: -18,
      fill: new Fill({ color: '#333' }),
      stroke: new Stroke({ color: 'white', width: 3 }),
    }),
  });
};

const MapComponent = ({ robots }) => {
  const mapElement = useRef();
  const mapRef = useRef();
  const vectorSourceRef = useRef();

  // 1. Mount-Phase: Initialisierung der Karte (läuft nur einmal)
  useEffect(() => {
    const vectorSource = new VectorSource();
    const vectorLayer = new VectorLayer({ source: vectorSource });

    vectorSourceRef.current = vectorSource;

    const map = new Map({
      target: mapElement.current,
      layers: [
        new TileLayer({ source: new OSM() }),
        vectorLayer,
      ],
      view: new View({
        center: fromLonLat([12.3731, 51.3397]),
        zoom: 12,
      }),
    });

    mapRef.current = map;

    return () => map.setTarget(null);
  }, []);

  // 2. Update-Phase: Features aktualisieren statt neu erstellen
  useEffect(() => {
    if (!vectorSourceRef.current) return;

    vectorSourceRef.current.clear();

    const features = robots.map((robot) => {
      const feature = new Feature({
        geometry: new Point(fromLonLat([parseFloat(robot.lon), parseFloat(robot.lat)])),
        name: robot.name,
      });
      
      //Individueller Stil pro Roboter
      feature.setStyle(createStyle(robot));
      return feature;
    });

    vectorSourceRef.current.addFeatures(features);
  }, [robots]);

  return (
    <div
      ref={mapElement}
      style={{ width: '100%', height: '500px', border: '1px solid black' }}
    />
  );
};

export default MapComponent;