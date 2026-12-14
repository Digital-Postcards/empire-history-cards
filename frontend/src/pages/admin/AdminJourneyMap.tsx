import { useState, useEffect, FormEvent } from "react";
import { MapContainer, ZoomControl, Tooltip, Marker, Polyline } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import HistoricMap from "../../components/map/historicmap";
import L from "leaflet";
import {
    Box,
    Typography,
    TextField,
    Button,
    Checkbox,
    FormControlLabel,
    Autocomplete,
    Chip,
    IconButton,
    Divider,
} from "@mui/material";
import { Plus, Search, X } from "lucide-react";
import { pixelToLatLng, latLngToPixel, IMAGE_WIDTH, IMAGE_HEIGHT } from "utils/historicMap";
import { PIN_COLORS, ROUTE_EDGE_STYLE, ROUTE_STYLE, dropPin, loopingLegs, wavyRoute } from "components/map/journey";

const MAX_VIA_STOPS = 3;

// New pins start in the middle of the map image, ready to be dragged.
const CENTRE: [number, number] = [IMAGE_WIDTH / 2, IMAGE_HEIGHT / 2];

interface Stop {
    country: string;
    city: string;
    coordinates: [number, number];
}

interface ApiStop {
    country: string;
    city?: string;
    coordinates: number[];
}

interface JourneyCard {
    _id: string;
    number: number;
    item: string;
    journey?: {
        start: ApiStop;
        via?: ApiStop[];
        end: ApiStop;
    };
    isLocal?: boolean;
}

const emptyStop = (): Stop => ({ country: "", city: "", coordinates: [...CENTRE] });

type Pin = { key: string; label: string; title: string; color: string; stop: Stop; move: (moved: Stop) => void };

// The server leaves city out when none was entered, the form always wants a string.
const toFormStop = (stop?: ApiStop): Stop =>
    stop
        ? { country: stop.country, city: stop.city ?? "", coordinates: [stop.coordinates[0], stop.coordinates[1]] }
        : emptyStop();

const toApiStop = (stop: Stop): ApiStop => ({
    country: stop.country.trim(),
    city: stop.city.trim(),
    coordinates: stop.coordinates,
});

// Keeps a dragged pin on the map image, the server rejects anything outside it.
const clampToImage = ([x, y]: [number, number]): [number, number] => [
    Math.min(Math.max(x, 0), IMAGE_WIDTH),
    Math.min(Math.max(y, 0), IMAGE_HEIGHT),
];

interface StopFieldsProps {
    label: string;
    color: string;
    stop: Stop;
    countryOptions: string[];
    onChange: (stop: Stop) => void;
    countryDisabled?: boolean;
    onRemove?: () => void;
}

const StopFields = ({ label, color, stop, countryOptions, onChange, countryDisabled, onRemove }: StopFieldsProps) => (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: "50%", backgroundColor: color }} />
            <Typography variant="body2" fontWeight={600} sx={{ flex: 1 }}>
                {label}
            </Typography>
            {onRemove && (
                <IconButton size="small" aria-label={`Remove ${label}`} onClick={onRemove}>
                    <X size={16} />
                </IconButton>
            )}
        </Box>
        <Autocomplete
            freeSolo
            size="small"
            options={countryOptions}
            disabled={countryDisabled}
            inputValue={stop.country}
            onInputChange={(_, country) => onChange({ ...stop, country })}
            renderInput={(params) => <TextField {...params} label="Country" />}
        />
        <TextField
            size="small"
            label="City (optional)"
            value={stop.city}
            onChange={(e) => onChange({ ...stop, city: e.target.value })}
        />
    </Box>
);

const AdminJourneyMap = () => {
    const [countryOptions, setCountryOptions] = useState<string[]>([]);
    const [cards, setCards] = useState<JourneyCard[]>([]);
    const [isLoadingCards, setIsLoadingCards] = useState(true);
    const [searchNumber, setSearchNumber] = useState("");
    const [searchError, setSearchError] = useState<string | null>(null);
    const [card, setCard] = useState<JourneyCard | null>(null);

    const [start, setStart] = useState<Stop>(emptyStop());
    const [via, setVia] = useState<Stop[]>([]);
    const [end, setEnd] = useState<Stop>(emptyStop());
    const [isLocal, setIsLocal] = useState(false);

    const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
    const [saveError, setSaveError] = useState<string | null>(null);

    // Country names from the Map Pin Editor, offered as suggestions
    useEffect(() => {
        const getCountries = async () => {
            const res = await fetch(`${process.env.REACT_APP_SERVER_URL}/api/map/countries`);
            const data: { name: string }[] = await res.json();
            setCountryOptions(Array.from(new Set(data.map((c) => c.name))).sort());
        };
        getCountries();
    }, []);

    // Every card with just its journey fields, loaded once and searched in the browser
    useEffect(() => {
        const getCards = async () => {
            try {
                const res = await fetch(`${process.env.REACT_APP_SERVER_URL}/api/cards/journeys`);
                if (!res.ok) {
                    throw new Error(`Fetching cards failed with ${res.status}`);
                }
                setCards(await res.json());
            } catch (error) {
                console.error("Failed to fetch cards:", error);
                setSearchError("Could not load cards, please refresh the page");
            } finally {
                setIsLoadingCards(false);
            }
        };
        getCards();
    }, []);

    const loadJourney = (journey: JourneyCard) => {
        setCard(journey);
        setStart(toFormStop(journey.journey?.start));
        setVia((journey.journey?.via ?? []).map(toFormStop));
        setEnd(toFormStop(journey.journey?.end));
        setIsLocal(journey.isLocal ?? false);
        setSaveStatus("idle");
        setSaveError(null);
    };

    const handleSearch = (e: FormEvent) => {
        e.preventDefault();
        const number = searchNumber.trim();
        if (!/^\d+$/.test(number)) {
            setSearchError("Enter a card number");
            return;
        }

        const found = cards.find((c) => c.number === Number(number));
        if (!found) {
            setSearchError(`No card with number ${number}`);
            return;
        }
        setSearchError(null);
        loadJourney(found);
    };

    const handleSave = async () => {
        if (!card) return;
        if (!start.country.trim() || (!isLocal && !end.country.trim())) {
            setSaveStatus("error");
            setSaveError("Enter a start and end country");
            return;
        }

        // A local journey stays in one country, so the end shares the start's country but keeps its own pin
        const apiEnd = isLocal ? { ...toApiStop(end), country: start.country.trim() } : toApiStop(end);

        setSaveStatus("saving");
        setSaveError(null);
        try {
            const res = await fetch(`${process.env.REACT_APP_SERVER_URL}/api/cards/${card._id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    journey: {
                        start: toApiStop(start),
                        ...(via.length > 0 && { via: via.map(toApiStop) }),
                        end: apiEnd,
                    },
                    isLocal,
                }),
                credentials: "include",
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Saving journey failed with ${res.status}`);
            }
            // The card update returns the whole card, only its journey fields are needed here
            const { card: saved }: { card: JourneyCard } = await res.json();
            const updated = { ...card, journey: saved.journey, isLocal: saved.isLocal };
            // Keep the loaded list in step, so searching this card again shows the saved journey
            setCards((prev) => prev.map((c) => (c._id === updated._id ? updated : c)));
            loadJourney(updated);
            setSaveStatus("saved");
            setTimeout(() => setSaveStatus("idle"), 2000);
        } catch (error) {
            console.error("Failed to save journey:", error);
            setSaveStatus("error");
            setSaveError((error as Error).message);
        }
    };

    const updateVia = (index: number, stop: Stop) => setVia((prev) => prev.map((v, i) => (i === index ? stop : v)));

    // Every pin on the map, in journey order. A local journey has an end pin too.
    const pins: Pin[] = [];

    if (card) {
        pins.push({ key: "start", label: "S", title: "Start", color: PIN_COLORS.start, stop: start, move: setStart });

        via.forEach((stop, i) => {
            pins.push({
                key: `via-${i}`,
                label: "",
                title: `Via ${i + 1}`,
                color: PIN_COLORS.via,
                stop,
                move: (moved) => updateVia(i, moved),
            });
        });

        pins.push({ key: "end", label: "E", title: "End", color: PIN_COLORS.end, stop: end, move: setEnd });
    }

    const route = wavyRoute(
        pins.map((pin) => pixelToLatLng(...pin.stop.coordinates)),
        loopingLegs(
            pins.map((pin) => pin.stop),
            isLocal,
        ),
    );

    return (
        <Box sx={{ display: "flex", height: "calc(100vh - 64px)" }}>
            {/* Beside the map rather than over it, so it never hides pins in Asia */}
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <MapContainer
                    style={{ width: "100%", height: "100%" }}
                    center={[22, 0]}
                    zoomControl={false}
                    zoom={1}
                    minZoom={2}
                    maxZoom={4}
                    scrollWheelZoom={true}
                    crs={L.CRS.EPSG3857}>
                    <ZoomControl position="topleft" />
                    <HistoricMap />

                    {route.length > 1 && (
                        <>
                            <Polyline positions={route} pathOptions={ROUTE_EDGE_STYLE} />
                            <Polyline positions={route} pathOptions={ROUTE_STYLE} />
                        </>
                    )}

                    {pins.map((pin) => (
                        <Marker
                            key={pin.key}
                            position={pixelToLatLng(...pin.stop.coordinates)}
                            icon={dropPin(pin.label, pin.color, true)}
                            draggable={true}
                            eventHandlers={{
                                dragend: (e) => {
                                    const { lat, lng } = e.target.getLatLng();
                                    const coordinates = clampToImage(latLngToPixel(lat, lng));
                                    // Snap back onto the image if it was dropped off the edge
                                    e.target.setLatLng(pixelToLatLng(...coordinates));
                                    pin.move({ ...pin.stop, coordinates });
                                },
                            }}>
                            <Tooltip direction="top">
                                <strong>{pin.title}</strong>
                                {pin.stop.country &&
                                    ` - ${[pin.stop.city, pin.stop.country].filter(Boolean).join(", ")}`}
                            </Tooltip>
                        </Marker>
                    ))}
                </MapContainer>
            </Box>

            <Box
                sx={{
                    width: 360,
                    flexShrink: 0,
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                    backgroundColor: "white",
                    padding: "12px 20px",
                    borderLeft: "1px solid #e5e7eb",
                }}>
                <Typography variant="subtitle1" fontWeight={600}>
                    Journey Editor
                </Typography>

                <Box component="form" onSubmit={handleSearch} sx={{ display: "flex", gap: 1 }}>
                    <TextField
                        size="small"
                        label="Card number"
                        value={searchNumber}
                        onChange={(e) => setSearchNumber(e.target.value)}
                        inputProps={{ inputMode: "numeric" }}
                        sx={{ flex: 1 }}
                    />
                    <Button type="submit" variant="outlined" disabled={isLoadingCards} startIcon={<Search size={16} />}>
                        Search
                    </Button>
                </Box>
                {searchError && (
                    <Typography variant="body2" color="error">
                        {searchError}
                    </Typography>
                )}

                {card && (
                    <>
                        <Divider />
                        <Typography variant="body2" fontWeight={600}>
                            {card.item === "postcard" ? "Postcard" : "Trade Card"} #{card.number}
                        </Typography>
                        <Divider />
                        <FormControlLabel
                            control={<Checkbox checked={isLocal} onChange={(e) => setIsLocal(e.target.checked)} />}
                            label="Local (sent within one country)"
                        />

                        <StopFields
                            label="Start"
                            color={PIN_COLORS.start}
                            stop={start}
                            countryOptions={countryOptions}
                            onChange={setStart}
                        />

                        {via.map((stop, i) => (
                            <StopFields
                                key={i}
                                label={`Via ${i + 1}`}
                                color={PIN_COLORS.via}
                                stop={stop}
                                countryOptions={countryOptions}
                                onChange={(changed) => updateVia(i, changed)}
                                onRemove={() => setVia((prev) => prev.filter((_, j) => j !== i))}
                            />
                        ))}
                        <Button
                            size="small"
                            startIcon={<Plus size={16} />}
                            disabled={via.length >= MAX_VIA_STOPS}
                            onClick={() => setVia((prev) => [...prev, emptyStop()])}
                            sx={{ alignSelf: "flex-start" }}>
                            Add via stop
                        </Button>

                        <StopFields
                            label="End"
                            color={PIN_COLORS.end}
                            stop={isLocal ? { ...end, country: start.country } : end}
                            countryOptions={countryOptions}
                            onChange={(changed) => setEnd(isLocal ? { ...changed, country: end.country } : changed)}
                            countryDisabled={isLocal}
                        />

                        <Typography variant="body2" color="text.secondary">
                            Drag the pins on the map to place each stop. New pins start in the middle of the map.
                        </Typography>

                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            <Button variant="contained" onClick={handleSave} disabled={saveStatus === "saving"}>
                                Save
                            </Button>
                            {saveStatus === "saving" && <Chip label="Saving" size="small" color="warning" />}
                            {saveStatus === "saved" && <Chip label="Saved" size="small" color="success" />}
                            {saveStatus === "error" && <Chip label="Error" size="small" color="error" />}
                        </Box>
                        {saveError && (
                            <Typography variant="body2" color="error">
                                {saveError}
                            </Typography>
                        )}
                    </>
                )}
            </Box>
        </Box>
    );
};

export default AdminJourneyMap;
