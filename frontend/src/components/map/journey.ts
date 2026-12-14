// Drawing helpers for postcard journeys, shared by the public map and the
// admin journey editor.
import L from "leaflet";

export interface JourneyStop {
    country: string;
    city?: string;
    coordinates: number[];
}

export interface Journey {
    start: JourneyStop;
    via?: JourneyStop[];
    end: JourneyStop;
}

export interface PostcardJourney {
    _id: string;
    number: number;
    item: string;
    imageLinks?: { link: string }[];
    journey?: Journey;
    isLocal?: boolean;
}

export const PIN_COLORS = {
    start: "#2e7d32",
    via: "#1565c0",
    end: "#c62828",
};

export const ROUTE_COLOR = "white";

// A thin white dashed line. It is drawn twice: first wider in a faint dark
// shade, then in white on top. The dash pattern is in screen pixels, so the
// dark copy lines up as a soft edge around every white dash and keeps it
// visible on the pale parts of the 1910 map.
const ROUTE_DASHES: L.PathOptions = { dashArray: "6 6", lineCap: "round" };
export const ROUTE_EDGE_STYLE: L.PathOptions = { ...ROUTE_DASHES, color: "#1f2937", weight: 4, opacity: 0.35 };
export const ROUTE_STYLE: L.PathOptions = { ...ROUTE_DASHES, color: ROUTE_COLOR, weight: 2 };

// How far each leg bends away from a straight line, as a share of its length.
const WAVE = 0.25;
const SAMPLES_PER_LEG = 50;

// A leg that stays inside one country curls into this many loops on its way.
const LOOPS = 2;
const SAMPLES_PER_LOOP_LEG = 120;
// Smallest loop radius, in pixels at zoom 0 (about 6px on screen at zoom 2),
// so loops on a short leg are still visible.
const MIN_LOOP_RADIUS = 1.5;

// Curves are worked out in the map's own projection so they look the same as
// what is drawn on screen, then turned back into lat/lng for Leaflet.
const toPoint = (position: [number, number]) => L.CRS.EPSG3857.latLngToPoint(L.latLng(position), 0);
const toLatLng = (point: L.Point) => L.CRS.EPSG3857.pointToLatLng(point, 0);

// One leg of a route: where it is at t (0 = leaving a stop, 1 = arriving at
// the next), and the t where its direction arrow sits.
interface Leg {
    at: (t: number) => L.Point;
    arrowAt: number;
    samples: number;
}

/**
 * An S-shaped cubic curve from one stop to the next: the first third bends
 * one way, the last third the other. Alternate legs start bending to opposite
 * sides so the whole route snakes.
 */
const wavyLeg = (from: L.Point, to: L.Point, leg: number): Leg => {
    const along = to.subtract(from);
    const side = leg % 2 === 0 ? 1 : -1;
    const bend = L.point(-along.y, along.x).multiplyBy(WAVE * side);
    const [p0, p1, p2, p3] = [
        from,
        from.add(along.divideBy(3)).add(bend),
        from.add(along.multiplyBy(2 / 3)).subtract(bend),
        to,
    ];
    return {
        at: (t) => {
            const u = 1 - t;
            return p0
                .multiplyBy(u * u * u)
                .add(p1.multiplyBy(3 * u * u * t))
                .add(p2.multiplyBy(3 * u * t * t))
                .add(p3.multiplyBy(t * t * t));
        },
        arrowAt: 0.5,
        samples: SAMPLES_PER_LEG,
    };
};

/**
 * A leg that curls into loops, like a pen doodling its way across a country.
 * It rolls a circle along the straight line between the stops; the circle is
 * big enough that the line crosses back over itself once per turn. When both
 * stops are on the same spot it draws a single round loop back to it.
 */
const loopingLeg = (from: L.Point, to: L.Point): Leg => {
    const length = from.distanceTo(to);
    if (length < 0.01) {
        return {
            at: (t) => {
                const turn = 2 * Math.PI * t;
                return from.add(L.point(Math.sin(turn), Math.cos(turn) - 1).multiplyBy(MIN_LOOP_RADIUS * 2));
            },
            arrowAt: 0.5,
            samples: SAMPLES_PER_LOOP_LEG,
        };
    }
    const forward = to.subtract(from).divideBy(length);
    const sideways = L.point(forward.y, -forward.x);
    const radius = Math.max((0.3 * length) / LOOPS, MIN_LOOP_RADIUS);
    return {
        at: (t) => {
            const turn = 2 * Math.PI * LOOPS * t;
            return from
                .add(forward.multiplyBy(length * t - radius * Math.sin(turn)))
                .add(sideways.multiplyBy(radius * (1 - Math.cos(turn))));
        },
        // The top of the middle loop, where the line is heading toward the next stop
        arrowAt: (Math.floor(LOOPS / 2) + 0.5) / LOOPS,
        samples: SAMPLES_PER_LOOP_LEG,
    };
};

const routeLegs = (positions: [number, number][], looping: boolean[]) =>
    positions.slice(1).map((position, i) => {
        const [from, to] = [toPoint(positions[i]), toPoint(position)];
        return looping[i] ? loopingLeg(from, to) : wavyLeg(from, to, i);
    });

const sameCountry = (a: JourneyStop, b: JourneyStop) =>
    !!a.country.trim() && a.country.trim().toLowerCase() === b.country.trim().toLowerCase();

/** Which legs between these stops loop: every leg of a local journey, and any leg that stays in one country. */
export const loopingLegs = (stops: JourneyStop[], isLocal = false) =>
    stops.slice(1).map((stop, i) => isLocal || sameCountry(stops[i], stop));

/** The points of the route through every stop, ready for a Polyline. */
export const wavyRoute = (positions: [number, number][], looping: boolean[] = []) => {
    const route: L.LatLng[] = positions.length ? [L.latLng(positions[0])] : [];
    routeLegs(positions, looping).forEach((leg) => {
        for (let s = 1; s <= leg.samples; s++) route.push(toLatLng(leg.at(s / leg.samples)));
    });
    return route;
};

// A teardrop map pin, 24 wide and 34 tall, with its point at the bottom centre.
const PIN_PATH = "M12 1C5.9 1 1 5.9 1 12c0 8.3 11 21 11 21s11-12.7 11-21C23 5.9 18.1 1 12 1z";

/**
 * A journey stop drawn as a map pin whose point sits exactly on the stop.
 * Start and end get a full-size pin with S or E in the head; stops in between
 * get a smaller pin with a white dot. label is always a fixed letter, never
 * text typed by a user.
 */
export const dropPin = (label: string, color: string, draggable = false) => {
    const scale = label ? 1 : 0.7;
    const [width, height] = [24 * scale, 34 * scale];
    return L.divIcon({
        className: "",
        html: `<svg width="${width}" height="${height}" viewBox="0 0 24 34" style="
                overflow: visible;
                filter: drop-shadow(0 2px 2px rgba(0,0,0,0.45));
                cursor: ${draggable ? "grab" : "pointer"};
                ">
                <path d="${PIN_PATH}" fill="${color}" stroke="white" stroke-width="1.5" />
                ${
                    label
                        ? `<text x="12" y="12" dy="0.36em" text-anchor="middle"
                            fill="white" font-family="sans-serif" font-weight="bold" font-size="12">${label}</text>`
                        : `<circle cx="12" cy="12" r="4" fill="white" />`
                }
                </svg>`,
        iconSize: [width, height],
        iconAnchor: [width / 2, height],
        tooltipAnchor: [0, -height],
    });
};

// A small white triangle pointing right, turned to face along the route. The
// dark outline keeps it visible on every colour of the 1910 map.
const arrowIcon = (degrees: number) =>
    L.divIcon({
        className: "",
        html: `<div style="
                width: 0;
                height: 0;
                border-top: 5px solid transparent;
                border-bottom: 5px solid transparent;
                border-left: 9px solid ${ROUTE_COLOR};
                transform: rotate(${degrees}deg);
                filter: drop-shadow(0 0 1px rgba(0,0,0,0.6)) drop-shadow(0 0 1px rgba(0,0,0,0.6));
                "></div>`,
        iconSize: [9, 10],
        iconAnchor: [4.5, 5],
    });

/**
 * One arrow on each leg of the route, turned to follow the line toward the
 * next stop. Wavy legs too short to see get no arrow.
 */
export const routeArrows = (positions: [number, number][], looping: boolean[] = []) =>
    routeLegs(positions, looping).flatMap((leg, i) => {
        if (!looping[i] && leg.at(0).distanceTo(leg.at(1)) < 1) return [];
        const heading = leg.at(leg.arrowAt + 0.001).subtract(leg.at(leg.arrowAt - 0.001));
        return [
            {
                position: toLatLng(leg.at(leg.arrowAt)),
                icon: arrowIcon((Math.atan2(heading.y, heading.x) * 180) / Math.PI),
            },
        ];
    });

// "Calcutta, India", or just "India" when no city was entered.
export const describeStop = (stop: JourneyStop) => [stop.city, stop.country].filter(Boolean).join(", ");

// Front images end in A (224A.jpeg), backs in B. The back has the address and postmark.
export const findImage = (card: { imageLinks?: { link: string }[] }, side: "A" | "B") =>
    card.imageLinks?.find((image) => new RegExp(`${side}\\.(jpe?g|png)$`, "i").test(image.link));

export interface JourneyPin {
    key: string;
    label: string;
    title: string;
    color: string;
    stop: JourneyStop;
}

/**
 * The stops of a saved journey in travel order. Only start (S) and end (E)
 * carry a label; the arrows show the order of the stops in between.
 * A local journey stays in one country but still has its own end pin.
 */
export const journeyPins = (card: PostcardJourney): JourneyPin[] => {
    const pins: JourneyPin[] = [];
    const journey = card.journey;
    if (!journey) return pins;

    pins.push({
        key: "start",
        label: "S",
        title: "Start",
        color: PIN_COLORS.start,
        stop: journey.start,
    });
    (journey.via ?? []).forEach((stop, i) =>
        pins.push({ key: `via-${i}`, label: "", title: `Via ${i + 1}`, color: PIN_COLORS.via, stop }),
    );
    pins.push({ key: "end", label: "E", title: "End", color: PIN_COLORS.end, stop: journey.end });
    return pins;
};
