import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Play, Square, RotateCcw, MapPin, Navigation, DollarSign } from 'lucide-react';

interface Position {
  latitude: number;
  longitude: number;
  timestamp: number;
}

interface TripData {
  distance: number;
  fare: number;
}

// Configuración de tarifas
const FARE_CONFIG = {
  baseFare: 50, // Tarifa base
  pricePerKm: 1.20 // Precio por kilómetro
};

// Función para calcular distancia entre dos puntos GPS (fórmula Haversine)
const calculateDistance = (pos1: Position, pos2: Position): number => {
  const R = 6371e3; // Radio de la Tierra en metros
  const lat1 = (pos1.latitude * Math.PI) / 180;
  const lon1 = (pos1.longitude * Math.PI) / 180;
  const lat2 = (pos2.latitude * Math.PI) / 180;
  const lon2 = (pos2.longitude * Math.PI) / 180;

  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distancia en metros
};

// Componente principal de la aplicación
function App() {
  const [tripData, setTripData] = useState<TripData>({
    distance: 0,
    fare: FARE_CONFIG.baseFare,
  });
  const [isActive, setIsActive] = useState(false);
  // Usamos useRef para mantener un estado 'en vivo' que las funciones de callback pueden ver
  const isActiveRef = useRef(false);

  const [currentPosition, setCurrentPosition] = useState<Position | null>(null);
  const [watchId, setWatchId] = useState<number | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<'loading' | 'available' | 'error'>('loading');

  // Usamos useRef para mantener el valor de lastPosition sin causar re-renders innecesarios
  const lastPositionRef = useRef<Position | null>(null);
  const simulationIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Función para calcular la tarifa
  const calculateFare = useCallback((distanceKm: number) => {
    const distanceFare = distanceKm * FARE_CONFIG.pricePerKm;
    return FARE_CONFIG.baseFare + distanceFare;
  }, []);

  // Manejar nueva posición GPS
  const handlePositionUpdate = useCallback((position: Position) => {
    setCurrentPosition(position);
    setGpsStatus('available');

    // Ahora verificamos la referencia 'en vivo' del estado activo
    if (isActiveRef.current) {
      if (lastPositionRef.current) {
        // La distancia se calcula en metros para mayor precisión.
        const newDistanceMeters = calculateDistance(lastPositionRef.current, position);
        
        // El umbral de 5 metros es bueno para filtrar el "ruido" GPS.
        const THRESHOLD = 5; 
        if (newDistanceMeters > THRESHOLD) {
          // Convertimos a km para sumar al total
          const newDistanceKm = newDistanceMeters / 1000;
          setTripData(prev => {
            const totalDistance = prev.distance + newDistanceKm;
            return {
              ...prev,
              distance: totalDistance,
              fare: calculateFare(totalDistance)
            };
          });
        }

              // SIEMPRE ACTUALIZAR la última posición con la nueva
      lastPositionRef.current = position;
        
      }
    }
  }, [calculateFare]);

  // Inicializar GPS
  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const position: Position = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            timestamp: Date.now()
          };
          // Una vez que tenemos la primera posición, la guardamos
          setCurrentPosition(position);
          lastPositionRef.current = position;
          setGpsStatus('available');
        },
        () => setGpsStatus('error'),
        { enableHighAccuracy: true }
      );
    } else {
      setGpsStatus('error');
    }
  }, []);

  // Iniciar taxímetro
  const startTrip = () => {
    if (currentPosition) {
      // Marcamos el viaje como activo en la referencia, que es inmediata
      isActiveRef.current = true;
      setIsActive(true);

      // Luego, iniciamos el seguimiento de la posición.
      const id = navigator.geolocation.watchPosition(
        (pos) => {
          const position: Position = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            timestamp: Date.now()
          };
          // handlePositionUpdate ahora usa el valor de la referencia
          handlePositionUpdate(position);
        },
        (error) => console.error('GPS Error:', error),
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 5000 }
      );

      setWatchId(id);
    }
  };

  // Detener taxímetro
  const stopTrip = () => {
    if (watchId) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
    }
    isActiveRef.current = false;
    setIsActive(false);
  };

  // Resetear taxímetro
  const resetTrip = () => {
    if (watchId) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
    }
    // Si la simulación está activa, la detenemos.
    if (simulationIntervalRef.current) {
        clearInterval(simulationIntervalRef.current);
    }
    setTripData({
      distance: 0,
      fare: FARE_CONFIG.baseFare,
    });
    // Reseteamos el estado de la referencia
    isActiveRef.current = false;
    setIsActive(false);
    // Reseteamos también el valor del ref
    lastPositionRef.current = currentPosition;
    setIsSimulating(false);
  };

  // Simulador de movimiento para pruebas
  const simulateMovement = () => {
    if (!currentPosition) return;
    
    // Detener cualquier simulación previa
    if (simulationIntervalRef.current) {
      clearInterval(simulationIntervalRef.current);
    }

    setIsSimulating(true);
    let simulatedLat = currentPosition.latitude;
    let simulatedLng = currentPosition.longitude;
    
    simulationIntervalRef.current = setInterval(() => {
      // Simular movimiento aleatorio
      simulatedLat += (Math.random() - 0.5) * 0.0005; // Movimiento más pequeño y realista
      simulatedLng += (Math.random() - 0.5) * 0.0005;
      
      const simulatedPosition: Position = {
        latitude: simulatedLat,
        longitude: simulatedLng,
        timestamp: Date.now()
      };
      
      handlePositionUpdate(simulatedPosition);
    }, 1000); // Intervalo más corto para simulación más fluida

    // Detener simulación después de 30 segundos
    setTimeout(() => {
      if (simulationIntervalRef.current) {
        clearInterval(simulationIntervalRef.current);
        setIsSimulating(false);
      }
    }, 30000);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center py-8">
      <div className="container mx-auto px-4 max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="bg-yellow-400 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg">
            <Navigation className="w-8 h-8 text-gray-800" />
          </div>
          <h1 className="text-3xl font-bold text-gray-800">Taxímetro GPS</h1>
          <p className="text-gray-600 mt-2">Sistema de medición por GPS</p>
        </div>

        {/* Estado GPS */}
        <div className="bg-white rounded-2xl shadow-xl p-6 mb-6">
          <div className="flex items-center justify-center mb-4">
            <MapPin className={`w-6 h-6 mr-2 ${
              gpsStatus === 'available' ? 'text-green-500' : 
              gpsStatus === 'loading' ? 'text-yellow-500' : 'text-red-500'
            }`} />
            <span className={`font-semibold ${
              gpsStatus === 'available' ? 'text-green-600' : 
              gpsStatus === 'loading' ? 'text-yellow-600' : 'text-red-600'
            }`}>
              {gpsStatus === 'available' ? 'GPS Conectado' : 
               gpsStatus === 'loading' ? 'Conectando GPS...' : 'GPS No Disponible'}
            </span>
          </div>

          {currentPosition && (
            <div className="text-xs text-gray-500 text-center">
              Lat: {currentPosition.latitude.toFixed(6)}<br/>
              Lng: {currentPosition.longitude.toFixed(6)}
            </div>
          )}
        </div>

        {/* Display Principal */}
        <div className="bg-white rounded-2xl shadow-xl p-8 mb-6">
          {/* Tarifa */}
          <div className="text-center mb-8">
            <div className="flex items-center justify-center mb-2">
              <DollarSign className="w-8 h-8 text-green-600 mr-2" />
              <span className="text-4xl font-bold text-gray-800">
                ${tripData.fare.toFixed(2)}
              </span>
            </div>
            <p className="text-gray-600">Tarifa Total</p>
          </div>

          {/* Métricas */}
          <div className="text-center mb-8">
            <div className="text-center">
              <div className="text-3xl font-bold text-blue-600 mb-2">
                {tripData.distance.toFixed(3)}
              </div>
              <p className="text-gray-600">Kilómetros</p>
              
              <div className="mt-4 p-3 bg-gray-50 rounded-lg">
                <div className="text-lg font-semibold text-gray-700">
                  {(tripData.distance * 1000).toFixed(1)} metros
                </div>
                <div className="text-sm text-gray-500 mt-1">
                  Distancia total recorrida
                </div>
              </div>
            </div>
          </div>

          {/* Estado del Viaje */}
          <div className="text-center mb-6">
            <div className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-semibold ${
              isActive 
                ? 'bg-green-100 text-green-800' 
                : 'bg-gray-100 text-gray-800'
            }`}>
              {isActive ? 'VIAJE EN CURSO' : 'TAXÍMETRO DETENIDO'}
            </div>
          </div>

          {/* Controles */}
          <div className="flex gap-3 mb-4">
            <button
              onClick={isActive ? stopTrip : startTrip}
              disabled={gpsStatus !== 'available'}
              className={`flex-1 flex items-center justify-center py-3 px-4 rounded-xl font-semibold transition-all duration-200 ${
                isActive
                  ? 'bg-red-500 hover:bg-red-600 text-white shadow-lg hover:shadow-xl'
                  : 'bg-green-500 hover:bg-green-600 text-white shadow-lg hover:shadow-xl disabled:bg-gray-300 disabled:cursor-not-allowed'
              }`}
            >
              {isActive ? (
                <><Square className="w-5 h-5 mr-2" /> Detener</>
              ) : (
                <><Play className="w-5 h-5 mr-2" /> Iniciar</>
              )}
            </button>
            
            <button
              onClick={resetTrip}
              className="flex items-center justify-center py-3 px-4 rounded-xl font-semibold bg-gray-500 hover:bg-gray-600 text-white transition-all duration-200 shadow-lg hover:shadow-xl"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>

          {/* Botón de Simulación */}
          <button
            onClick={simulateMovement}
            disabled={isSimulating || gpsStatus !== 'available'}
            className={`w-full py-3 px-4 rounded-xl font-semibold transition-all duration-200 ${
              isSimulating
                ? 'bg-orange-300 text-orange-800 cursor-not-allowed'
                : 'bg-orange-500 hover:bg-orange-600 text-white shadow-lg hover:shadow-xl disabled:bg-gray-300 disabled:cursor-not-allowed'
            }`}
          >
            {isSimulating ? 'Simulando Movimiento...' : '🧪 Probar Simulación'}
          </button>
        </div>

        {/* Información de Tarifas */}
        <div className="bg-white rounded-2xl shadow-xl p-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4 text-center">Tarifas</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Bajada de bandera:</span>
              <span className="font-semibold">${FARE_CONFIG.baseFare.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Por kilómetro:</span>
              <span className="font-semibold">${FARE_CONFIG.pricePerKm.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;