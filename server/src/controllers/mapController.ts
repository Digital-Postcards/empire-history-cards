import { Request, Response, NextFunction } from "express";
import MapService from "../services/map";

export class MapController {
  private mapService: MapService = new MapService();

  constructor() {
    this.getAllLocations = this.getAllLocations.bind(this);
    this.getCountries = this.getCountries.bind(this);
    this.updateCountryCoordinates = this.updateCountryCoordinates.bind(this);
    this.getJourneys = this.getJourneys.bind(this);
    this.getJourneyByNumber = this.getJourneyByNumber.bind(this);
    this.updateJourney = this.updateJourney.bind(this);
  }

  async getAllLocations(req: Request, res: Response, next: NextFunction) {
    const empire = req.query.empire as string;
    try {
      const cards = empire
        ? await this.mapService.getCardsByEmpire(empire, {
            _id: 1,
            number: 1,
            item: 1,
            empire: 1,
            country: 1,
            imageLinks: 1,
            originalLocation: 1,
            postLocation: 1,
          })
        : [];
      res.status(200).json(cards);
    } catch (error) {
      res.status(400).json({ message: (error as Error).message });
    }
  }

  async getCountries(req: Request, res: Response) {
    try {
      const empire = req.query.empire as string;
      const countries = await this.mapService.getCountries(empire);
      res.status(200).json(countries);
    } catch (error) {
      res.status(500).json({ message: "Error fetching countries" });
    }
  }

  async updateCountryCoordinates(req: Request, res: Response) {
    try {
      const updated = await this.mapService.updateCountryCoordinates(
        req.params.id,
        req.body.coordinates,
      );
      if (!updated) {
        res.status(404).json({ message: "Country not found" });
        return;
      }
      res.status(200).json(updated);
    } catch (error) {
      res.status(500).json({ message: "Error updating coordinates" });
    }
  }

  async getJourneys(req: Request, res: Response) {
    try {
      const cards = await this.mapService.getJourneys();
      res.status(200).json(cards);
    } catch (error) {
      res.status(500).json({ message: "Error fetching journeys" });
    }
  }

  async getJourneyByNumber(req: Request, res: Response) {
    // Digits only, so 1e3 or 0x10 can't sneak through Number()
    if (!/^\d+$/.test(req.params.number)) {
      res.status(400).json({ message: "Card number must be a whole number" });
      return;
    }
    try {
      const card = await this.mapService.getJourneyByNumber(
        Number(req.params.number),
      );
      if (!card) {
        res.status(404).json({ message: "Card not found" });
        return;
      }
      res.status(200).json(card);
    } catch (error) {
      res.status(500).json({ message: "Error fetching journey" });
    }
  }

  async updateJourney(req: Request, res: Response) {
    if (!/^\d+$/.test(req.params.number)) {
      res.status(400).json({ message: "Card number must be a whole number" });
      return;
    }
    const { journey, isLocal } = req.body ?? {};
    if (!journey?.start || !journey?.end) {
      res.status(400).json({ message: "Journey needs a start and an end" });
      return;
    }
    try {
      const card = await this.mapService.updateJourney(
        Number(req.params.number),
        journey,
        isLocal,
      );
      if (!card) {
        res.status(404).json({ message: "Card not found" });
        return;
      }
      res.status(200).json(card);
    } catch (error) {
      // Mongoose rejects a stop missing its country or coordinates
      if ((error as Error).name === "ValidationError") {
        res
          .status(400)
          .json({ message: "Each stop needs a country and coordinates" });
        return;
      }
      res.status(500).json({ message: "Error updating journey" });
    }
  }
}
