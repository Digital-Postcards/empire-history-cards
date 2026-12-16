// unit tests for the MapService journey methods
//
// No spies. CardModel is module-mocked and backed by a small in-memory store:
// find/findOne/findOneAndUpdate actually apply the query they are handed, so
// every assertion is toEqual on what comes back or on what ended up stored.
//
// getJourneys
//  1. returns only the cards that have a journey
//  2. a db error propagates to the caller
// getJourneyByNumber
//  3. returns the card with that number
//  4. returns null when no card has that number
// updateJourney
//  5. replaces the journey and isLocal, and returns the updated card
//  6. keeps a local journey's own end position
//  7. strips fields that aren't country, city or coordinates from each stop
//  8. never writes anything outside journey and isLocal
// 9. stores isLocal as false unless it is exactly true
// 10. stores an empty via list when via is missing
// 11. returns null when no card has that number

import MapService from "../../../services/map";
import CardModel from "../../../models/card";

jest.mock("../../../models/card");
jest.mock("../../../models/country");

let cardsDb: any[];

// Stored out of number order on purpose. Coordinates are [x, y] pixels on the 1910 map.
function freshCards() {
  return [
    {
      _id: "681a74d652b0f77b5515c19f",
      number: 951,
      item: "postcard",
      description: "A busy street in Bombay",
      isLocal: true,
      journey: {
        start: { country: "India", city: "Bombay", coordinates: [700, 330] },
        via: [],
        end: { country: "India", city: "Calcutta", coordinates: [745, 318] },
      },
    },
    {
      _id: "6811428f9a85ca7a737cb5dc",
      number: 224,
      item: "postcard",
      description: "Table Mountain from the bay",
      isLocal: false,
      journey: {
        start: {
          country: "South Africa",
          city: "Cape Town",
          coordinates: [612, 520],
        },
        via: [{ country: "England", city: "London", coordinates: [498, 198] }],
        end: { country: "USA", city: "New York", coordinates: [344, 242] },
      },
    },
    {
      _id: "6811428f9a85ca7a737cb5d9",
      number: 950,
      item: "postcard",
      description: "Canal houses in Amsterdam",
      isLocal: false,
    },
  ];
}

const bombayToCalcutta = {
  start: { country: "India", city: "Bombay", coordinates: [700, 330] },
  end: { country: "India", city: "Calcutta", coordinates: [745, 318] },
};

// Each query method hands back something with .populate() (and .sort() for
// find), the way mongoose does, resolving to cards from the store.
function installCardModelFake() {
  cardsDb = freshCards();

  (CardModel.find as jest.Mock).mockImplementation((filter: any) => ({
    sort: (order: any) => ({
      populate: () =>
        Promise.resolve(
          cardsDb
            .filter((c) => !filter["journey.start"] || c.journey?.start)
            .sort((a, b) => (a.number - b.number) * order.number),
        ),
    }),
  }));

  (CardModel.findOne as jest.Mock).mockImplementation((query: any) => ({
    populate: () =>
      Promise.resolve(cardsDb.find((c) => c.number === query.number) ?? null),
  }));

  (CardModel.findOneAndUpdate as jest.Mock).mockImplementation(
    (query: any, update: any) => ({
      populate: () => {
        const card = cardsDb.find((c) => c.number === query.number);
        if (!card) return Promise.resolve(null);
        Object.assign(card, update.$set);
        return Promise.resolve(card);
      },
    }),
  );
}

describe("MapService journeys", () => {
  let service: MapService;

  beforeEach(() => {
    jest.clearAllMocks();
    installCardModelFake();
    service = new MapService();
  });

  describe("getJourneys", () => {
    it("returns only the cards that have a journey", async () => {
      const result = await service.getJourneys();

      expect(result.map((c: any) => c.number)).toEqual([224, 951]);
    });

    it("propagates a db error to the caller", async () => {
      (CardModel.find as jest.Mock).mockImplementation(() => ({
        sort: () => ({ populate: () => Promise.reject(new Error("db down")) }),
      }));

      await expect(service.getJourneys()).rejects.toThrow("db down");
    });
  });

  describe("getJourneyByNumber", () => {
    it("returns the card with that number", async () => {
      const result: any = await service.getJourneyByNumber(224);

      expect(result).toEqual(cardsDb[1]);
    });

    it("returns null when no card has that number", async () => {
      expect(await service.getJourneyByNumber(9999)).toEqual(null);
    });
  });

  describe("updateJourney", () => {
    it("replaces the journey and isLocal, and returns the updated card", async () => {
      const result: any = await service.updateJourney(
        950,
        bombayToCalcutta,
        true,
      );

      expect(result).toEqual(cardsDb[2]);
      expect(cardsDb[2].isLocal).toEqual(true);
      expect(cardsDb[2].journey.start.city).toEqual("Bombay");
    });

    it("keeps a local journey's own end position", async () => {
      await service.updateJourney(950, bombayToCalcutta, true);

      expect(cardsDb[2].journey.end).toEqual({
        country: "India",
        city: "Calcutta",
        coordinates: [745, 318],
      });
    });

    it("strips fields that aren't country, city or coordinates from each stop", async () => {
      await service.updateJourney(
        950,
        {
          start: { ...bombayToCalcutta.start },
          via: [{ country: "Ceylon", coordinates: [720, 380], isAdmin: true }],
          end: { ...bombayToCalcutta.end, note: "extra" },
        },
        false,
      );

      expect(cardsDb[2].journey).toEqual({
        start: { country: "India", city: "Bombay", coordinates: [700, 330] },
        via: [{ country: "Ceylon", city: undefined, coordinates: [720, 380] }],
        end: { country: "India", city: "Calcutta", coordinates: [745, 318] },
      });
    });

    it("never writes anything outside journey and isLocal", async () => {
      await service.updateJourney(
        950,
        { ...bombayToCalcutta, description: "changed", number: 1 } as any,
        true,
      );

      expect(cardsDb[2].description).toEqual("Canal houses in Amsterdam");
      expect(cardsDb[2].number).toEqual(950);
    });

    it.each([["true"], [1], [undefined]])(
      "stores isLocal as false when it is %p, not exactly true",
      async (isLocal) => {
        await service.updateJourney(950, bombayToCalcutta, isLocal as any);

        expect(cardsDb[2].isLocal).toEqual(false);
      },
    );

    it("stores an empty via list when via is missing", async () => {
      await service.updateJourney(950, bombayToCalcutta, false);

      expect(cardsDb[2].journey.via).toEqual([]);
    });

    it("returns null when no card has that number", async () => {
      expect(
        await service.updateJourney(9999, bombayToCalcutta, false),
      ).toEqual(null);
    });
  });
});
