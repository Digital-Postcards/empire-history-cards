import CardModel from "../models/card";
import CountryModel from "../models/country";
export default class MapService {
  public async getCardsByEmpire(
    empire: string,
    projection?: Record<string, 0 | 1>,
  ) {
    if (!empire) return [];
    const empireCountries = await CountryModel.find({ empire });
    const countryNames = empireCountries.map((c) => c.name);

    const cards = await CardModel.find(
      {
        $or: [{ empire: empire }, { country: { $in: countryNames } }],
      },
      projection,
    ).populate("imageLinks");

    return cards.map((card: any) => card.toObject());
  }

  public async getCountries(empire?: string) {
    const filter = empire ? { empire } : {};
    return CountryModel.find(filter);
  }

  public async updateCountryCoordinates(id: string, coordinates: number[]) {
    return CountryModel.findByIdAndUpdate(id, { coordinates }, { new: true });
  }

  // Every card that has a journey, in card number order, for the public map
  public async getJourneys() {
    return CardModel.find(
      { "journey.start": { $exists: true } },
      JOURNEY_FIELDS,
    )
      .sort({ number: 1 })
      .populate("imageLinks");
  }

  // One card by its card number (not _id), for the admin journey editor
  public async getJourneyByNumber(number: number) {
    return CardModel.findOne({ number }, JOURNEY_FIELDS).populate("imageLinks");
  }

  // Replaces a card's journey. Only journey and isLocal are written, and each
  // stop is rebuilt from its own fields, so nothing else in the body reaches
  // the db. Returns null when no card has that number.
  public async updateJourney(number: number, journey: any, isLocal: boolean) {
    const cleanJourney = {
      start: this.toStop(journey?.start),
      via: Array.isArray(journey?.via) ? journey.via.map(this.toStop) : [],
      end: this.toStop(journey?.end),
    };
    return CardModel.findOneAndUpdate(
      { number },
      { $set: { journey: cleanJourney, isLocal: isLocal === true } },
      { new: true, runValidators: true, projection: JOURNEY_FIELDS },
    ).populate("imageLinks");
  }

  private toStop(stop: any) {
    return {
      country: stop?.country,
      city: stop?.city,
      coordinates: stop?.coordinates,
    };
  }
}

// The fields the journey screens need, for all three journey methods
const JOURNEY_FIELDS = {
  _id: 1,
  number: 1,
  item: 1,
  imageLinks: 1,
  journey: 1,
  isLocal: 1,
};
