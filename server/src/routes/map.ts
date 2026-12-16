import express, { Router } from "express";
import { MapController } from "../controllers";
import { authenticate } from "../middleware/authentication";

const mapRouter: Router = express.Router();
const mapController = new MapController();

// GET /api/map/allcardswithlocation - cards for an empire, with their locations
mapRouter.get("/allcardswithlocation", mapController.getAllLocations);

// GET /api/map/countries - all countries, optionally filtered by empire
mapRouter.get("/countries", mapController.getCountries);

// PATCH /api/map/countries/:id - update coordinates after drag, admins only
mapRouter.patch("/countries/:id", authenticate, mapController.updateCountryCoordinates);

// GET /api/map/journeys - every card with a journey, for the public map
mapRouter.get("/journeys", mapController.getJourneys);

// GET /api/map/journeys/:number - one card by card number, for the admin editor
mapRouter.get("/journeys/:number", authenticate, mapController.getJourneyByNumber);

// PUT /api/map/journeys/:number - replace a card's journey, admins only
mapRouter.put("/journeys/:number", authenticate, mapController.updateJourney);

export default mapRouter;
