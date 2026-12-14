// Pins on the 1910 historic map are stored as [x, y] pixel positions on the
// map image. These convert between those pixels and Leaflet's lat/lng.

export const IMAGE_WIDTH = 1500;
export const IMAGE_HEIGHT = 780;

export const BOUNDS = {
    minLat: -70.912,
    maxLat: 82.774,
    minLng: -184.227,
    maxLng: 184.125,
};

export const pixelToLatLng = (x: number, y: number): [number, number] => {
    const lat = BOUNDS.maxLat - (y / IMAGE_HEIGHT) * (BOUNDS.maxLat - BOUNDS.minLat);
    const lng = BOUNDS.minLng + (x / IMAGE_WIDTH) * (BOUNDS.maxLng - BOUNDS.minLng);
    return [lat, lng];
};

export const latLngToPixel = (lat: number, lng: number): [number, number] => {
    const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * IMAGE_WIDTH;
    const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * IMAGE_HEIGHT;
    return [Math.round(x), Math.round(y)];
};
