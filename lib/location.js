/**
 * Calculates the great-circle distance between two lat/lng coordinates
 * using the Haversine formula. Returns distance in kilometres.
 *
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number} Distance in km
 */
export function calculateDistance(lat1, lon1, lat2, lon2) {
  const R    = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
    Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg) {
  return deg * (Math.PI / 180);
}

/**
 * Formats a distance in km to a human-readable string.
 * @param {number} km
 * @returns {string}
 */
export function formatDistance(km) {
  if (!isFinite(km) || km === Infinity) return 'Unknown distance';
  if (km < 0.1)  return 'Nearby';
  if (km < 1)    return `${Math.round(km * 1000)} m`;
  if (km < 10)   return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

/**
 * Requests the user's current position from the browser.
 * Returns a Promise<{ lat, lng, accuracy }>.
 * Rejects with a user-friendly message string on failure.
 *
 * @returns {Promise<{ lat: number, lng: number, accuracy: number }>}
 */
export function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        lat:      pos.coords.latitude,
        lng:      pos.coords.longitude,
        accuracy: pos.coords.accuracy,
      }),
      (err) => {
        const messages = {
          1: 'Location access was denied. Please allow location in your browser settings.',
          2: 'Your location could not be determined. Check your device settings.',
          3: 'Location request timed out. Please try again.',
        };
        reject(new Error(messages[err.code] ?? 'Could not determine your location.'));
      },
      {
        enableHighAccuracy: true,
        timeout:            10_000,
        maximumAge:         5 * 60 * 1000, // Cache for 5 minutes
      },
    );
  });
}

/**
 * Adds a `distance` field (in km) to each worker document,
 * then sorts by distance ascending. Ties broken by rating descending.
 * Workers with no location set are placed at the end.
 *
 * @param {Array} workers - Array of worker objects
 * @param {number} userLat
 * @param {number} userLng
 * @returns {Array} Sorted workers with added `distance` field
 */
export function sortWorkersByDistance(workers, userLat, userLng) {
  return [...workers]
    .map((w) => {
      if (!w.location?.lat || !w.location?.lng) {
        return { ...w, distance: Infinity };
      }
      return {
        ...w,
        distance: calculateDistance(userLat, userLng, w.location.lat, w.location.lng),
      };
    })
    .sort((a, b) => {
      // Primary: distance ascending
      if (a.distance !== b.distance) return a.distance - b.distance;
      // Secondary tiebreaker: rating descending
      return (b.rating ?? 0) - (a.rating ?? 0);
    });
}

/**
 * Returns only workers within radiusKm of the user, sorted nearest first.
 *
 * @param {Array}  workers
 * @param {number} userLat
 * @param {number} userLng
 * @param {number} [radiusKm=50]
 * @returns {Array}
 */
export function filterWorkersByRadius(workers, userLat, userLng, radiusKm = 50) {
  return sortWorkersByDistance(workers, userLat, userLng)
    .filter((w) => w.distance <= radiusKm);
}

/**
 * Calculates a distance-based price surcharge.
 * Workers farther away may add a small travel cost.
 *
 * @param {number} distanceKm
 * @param {number} basePrice
 * @returns {{ finalPrice: number, surchargePercent: number }}
 */
export function calculateDistancePricing(distanceKm, basePrice) {
  let surchargePercent = 0;
  if (distanceKm > 30)      surchargePercent = 20;
  else if (distanceKm > 15) surchargePercent = 10;
  else if (distanceKm > 5)  surchargePercent = 5;

  const finalPrice = parseFloat((basePrice * (1 + surchargePercent / 100)).toFixed(2));
  return { finalPrice, surchargePercent };
}