// import LeafletMap from "components/map";
import EmpireFilterMap from "components/map/empirefiltermap";

const Map = () => {
    return (
        // Fills the space below the navigation bar exactly, so the map page never scrolls
        <div style={{ position: "absolute", inset: 0 }}>
            <EmpireFilterMap />
        </div>
    );
};

export default Map;
