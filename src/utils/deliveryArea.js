export const MAIN_OUTLET_LOCATION = {
  latitude: 13.0210,
  longitude: 80.1614,
};

export const KNOWN_OUTLET_LOCATIONS = {
  1: { name: 'MaitreD Restaurant', latitude: 13.0210, longitude: 80.1614, restaurant_id: 1 },
  2: { name: 'MaitreD — MGR Nagar', latitude: 13.0350, longitude: 80.1970, restaurant_id: 2 },
  3: { name: 'MaitreD - Banglore', latitude: 12.8399, longitude: 77.6770, restaurant_id: 25 },
  25: { name: 'MaitreD - Banglore', latitude: 12.8399, longitude: 77.6770, restaurant_id: 25 },
  mugalivakkam: { name: 'MaitreD Restaurant', latitude: 13.0210, longitude: 80.1614, restaurant_id: 1 },
  mgrnagar: { name: 'MaitreD — MGR Nagar', latitude: 13.0350, longitude: 80.1970, restaurant_id: 2 },
  banglore: { name: 'MaitreD - Banglore', latitude: 12.8399, longitude: 77.6770, restaurant_id: 25 },
};

export const ALL_BRANCHES = [
  KNOWN_OUTLET_LOCATIONS[1],
  KNOWN_OUTLET_LOCATIONS[2],
  KNOWN_OUTLET_LOCATIONS[25],
];

export const DELIVERY_RADIUS_KM = 20;
export const DELIVERY_FEE_RATE_TEXT = '₹100 flat for first 5 km + ₹20/km thereafter';

export function resolveOutletLocation(outlet) {
  if (outlet) {
    const lat = Number(outlet.lat ?? outlet.latitude);
    const lng = Number(outlet.lng ?? outlet.longitude);
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
      return {
        name: outlet.name || 'MaitreD',
        latitude: lat,
        longitude: lng,
        restaurant_id: outlet.restaurant_id ? Number(outlet.restaurant_id) : (outlet.id ? Number(outlet.id) : undefined),
      };
    }

    const restId = outlet.restaurant_id ?? outlet.id;
    if (restId != null && KNOWN_OUTLET_LOCATIONS[restId]) {
      return KNOWN_OUTLET_LOCATIONS[restId];
    }

    const nameLower = (outlet.name || '').toLowerCase();
    if (nameLower.includes('mgr')) return KNOWN_OUTLET_LOCATIONS.mgrnagar;
    if (nameLower.includes('bang') || nameLower.includes('beng')) return KNOWN_OUTLET_LOCATIONS.banglore;
    if (nameLower.includes('muga')) return KNOWN_OUTLET_LOCATIONS.mugalivakkam;
  }
  return KNOWN_OUTLET_LOCATIONS[1];
}

export function getDistanceInKm(latitude, longitude, origin = MAIN_OUTLET_LOCATION) {
  if (latitude == null || longitude == null || !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) {
    return Infinity;
  }
  const lat = Number(latitude);
  const lng = Number(longitude);
  const earthRadiusKm = 6371;
  const toRadians = (value) => (value * Math.PI) / 180;
  const latitudeDelta = toRadians(lat - origin.latitude);
  const longitudeDelta = toRadians(lng - origin.longitude);
  const originLatitude = toRadians(origin.latitude);
  const targetLatitude = toRadians(lat);

  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.sin(longitudeDelta / 2) ** 2 * Math.cos(originLatitude) * Math.cos(targetLatitude);

  return 2 * earthRadiusKm * Math.asin(Math.sqrt(haversine));
}

export function isWithinDeliveryArea(latitude, longitude, outlet) {
  if (latitude == null || longitude == null || !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) {
    return false;
  }
  const resolvedOutlet = resolveOutletLocation(outlet);
  return getDistanceInKm(latitude, longitude, resolvedOutlet) <= DELIVERY_RADIUS_KM;
}

export function checkDeliveryCoverage(latitude, longitude, outlet) {
  const maxRadiusKm = DELIVERY_RADIUS_KM;

  if (latitude == null || longitude == null || !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) {
    return {
      isEligible: false,
      distanceKm: 0,
      maxRadiusKm,
      outletName: 'MaitreD',
      alternateBranch: null,
      title: 'Location Required',
      message: 'Please pin or select your precise delivery address on the map to confirm coverage.',
    };
  }

  const currentOutlet = resolveOutletLocation(outlet);
  const currentDistance = getDistanceInKm(latitude, longitude, currentOutlet);
  const isEligible = currentDistance <= maxRadiusKm;
  const formattedDistance = Number(currentDistance.toFixed(1));

  let alternateBranch = null;
  const otherBranches = ALL_BRANCHES.filter(
    (b) => b.name !== currentOutlet.name && b.restaurant_id !== currentOutlet.restaurant_id && b.restaurant_id !== 25
  );

  for (const branch of otherBranches) {
    const dist = getDistanceInKm(latitude, longitude, branch);
    if (dist <= maxRadiusKm) {
      alternateBranch = {
        name: branch.name,
        distanceKm: Number(dist.toFixed(1)),
        restaurant_id: branch.restaurant_id,
        isEligible: true,
      };
      break;
    }
  }

  let message = '';
  if (isEligible) {
    message = `Your address is within delivery range (${formattedDistance} km from ${currentOutlet.name}).`;
  } else {
    message = `Your address is ${formattedDistance} km away from ${currentOutlet.name}. We deliver strictly within ${maxRadiusKm} km to ensure hot, fresh meals and quick rider dispatch.`;
    if (alternateBranch && alternateBranch.isEligible) {
      message += ` However, ${alternateBranch.name} is only ${alternateBranch.distanceKm} km away and can deliver to you!`;
    }
  }

  return {
    isEligible,
    distanceKm: formattedDistance,
    maxRadiusKm,
    outletName: currentOutlet.name,
    alternateBranch,
    title: isEligible ? 'Within Delivery Range' : 'Restaurant Not Nearby',
    message,
  };
}

export function calculateDeliveryFee(distanceKm) {
  if (distanceKm == null || isNaN(distanceKm) || distanceKm <= 0) {
    return 100;
  }
  if (distanceKm <= 5) {
    return 100;
  }
  const extraKm = distanceKm - 5;
  return Math.round(100 + extraKm * 20);
}
