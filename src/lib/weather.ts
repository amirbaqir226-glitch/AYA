export interface LiveWeatherData {
  latitude: number;
  longitude: number;
  timezone: string;
  temperatureC: number;
  apparentTemperatureC: number;
  humidity: number;
  windSpeedKmh: number;
  condition: string;
  dailyHighC?: number;
  dailyLowC?: number;
}

export async function fetchLocalWeather(): Promise<{
  data: LiveWeatherData;
  contextSummary: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Geolocation is not supported in this browser.');
  }

  const coords = await new Promise<{ lat: number; lon: number }>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => reject(new Error(err.message || 'Location permission was denied.')),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  });

  const resp = await fetch(
    `/api/weather?lat=${encodeURIComponent(coords.lat)}&lon=${encodeURIComponent(coords.lon)}`
  );
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Could not retrieve live weather.');
  }

  const data = (await resp.json()) as LiveWeatherData;
  const contextSummary = `Location (${data.latitude.toFixed(2)}, ${data.longitude.toFixed(
    2
  )}, timezone ${data.timezone}): Condition=${data.condition}, Temperature=${
    data.temperatureC
  }°C, Feels like=${data.apparentTemperatureC}°C, Humidity=${data.humidity}%, Wind=${
    data.windSpeedKmh
  } km/h${
    typeof data.dailyHighC === 'number' && typeof data.dailyLowC === 'number'
      ? `, Today's High=${data.dailyHighC}°C / Low=${data.dailyLowC}°C`
      : ''
  }.`;

  return { data, contextSummary };
}

export function isWeatherQuery(text: string): boolean {
  const lower = text.toLowerCase();
  return /weather|temperature|forecast|rain|sunny|humid|clima|tiempo|temperatura|الطقس|الجو|درجة الحرارة|حرارة|مطر|هەوا|پلەی گەرما|کەشوهەوا/.test(
    lower
  );
}
