import { useEffect, useMemo } from "react";
import { Marker, Polyline, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import { pixelToLatLng } from "utils/historicMap";
import {
    PostcardJourney,
    ROUTE_EDGE_STYLE,
    ROUTE_STYLE,
    journeyPins,
    loopingLegs,
    dropPin,
    routeArrows,
    wavyRoute,
    describeStop,
} from "./journey";

interface JourneyRouteProps {
    journey: PostcardJourney;
    // Screen width covered by a panel on the right, kept clear when zooming to the route
    rightInset?: number;
}

// Draws one postcard's journey on the historic map and zooms to fit it.
const JourneyRoute = ({ journey, rightInset = 0 }: JourneyRouteProps) => {
    const map = useMap();
    const pins = useMemo(() => journeyPins(journey), [journey]);
    const positions = useMemo(
        () => pins.map((pin) => pixelToLatLng(pin.stop.coordinates[0], pin.stop.coordinates[1])),
        [pins],
    );
    const looping = useMemo(
        () =>
            loopingLegs(
                pins.map((pin) => pin.stop),
                journey.isLocal,
            ),
        [pins, journey.isLocal],
    );
    const route = useMemo(() => wavyRoute(positions, looping), [positions, looping]);
    const arrows = useMemo(() => routeArrows(positions, looping), [positions, looping]);

    // Fit the whole curve, not just the stops, so the bends are never cut off
    useEffect(() => {
        if (route.length === 0) return;
        map.fitBounds(L.latLngBounds(route), {
            paddingTopLeft: [60, 60],
            paddingBottomRight: [rightInset + 60, 60],
            maxZoom: 3,
        });
    }, [map, route, rightInset]);

    return (
        <>
            {positions.length > 1 && (
                <>
                    <Polyline positions={route} pathOptions={ROUTE_EDGE_STYLE} />
                    <Polyline positions={route} pathOptions={ROUTE_STYLE} />
                </>
            )}
            {arrows.map((arrow, i) => (
                <Marker key={`arrow-${i}`} position={arrow.position} icon={arrow.icon} interactive={false} />
            ))}
            {pins.map((pin, i) => (
                <Marker key={pin.key} position={positions[i]} icon={dropPin(pin.label, pin.color)} zIndexOffset={1000}>
                    <Tooltip direction="top">
                        <strong>{pin.title}</strong> - {describeStop(pin.stop)}
                    </Tooltip>
                </Marker>
            ))}
        </>
    );
};

export default JourneyRoute;
