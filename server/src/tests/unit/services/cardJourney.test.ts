// unit tests for CardService.getJourneyCards
//
// No spies. CardModel is module-mocked and CardModel.find applies the filter
// it is handed to the journey fixture below (via matchesFilter), so every
// assertion is on the cards that come back.
//
// hasJourney
//  1. hasJourney "true" returns only the cards that have a journey
//  2. any other hasJourney value is ignored, so every card comes back
//  3. no hasJourney returns every card
// other filters
//  4. type still applies alongside hasJourney
// order
//  5. cards come back in card number order, whatever order the db returns
// local journeys
//  6. a local journey comes back with isLocal and its own end position
// errors
//  7. a db error propagates to the caller

import CardService from "../../../services/card";
import CardModel from "../../../models/card";
import { matchesFilter } from "../../helpers/cardFixtures";

jest.mock("../../../models/card");
jest.mock("../../../models/tag");

// Stored out of number order on purpose. Coordinates are [x, y] pixels on the 1910 map.
const journeyCardsDb = [
  {
    _id: "681a74d652b0f77b5515c19f",
    number: 951,
    item: "postcard",
    isLocal: true,
    journey: {
      start: { country: "India", city: "Bombay", coordinates: [700, 330] },
      end: { country: "India", city: "Calcutta", coordinates: [745, 318] },
    },
  },
  {
    _id: "6811428f9a85ca7a737cb5dc",
    number: 224,
    item: "postcard",
    isLocal: false,
    journey: {
      start: { country: "South Africa", city: "Cape Town", coordinates: [612, 520] },
      via: [{ country: "England", city: "London", coordinates: [498, 198] }],
      end: { country: "USA", city: "New York", coordinates: [344, 242] },
    },
  },
  {
    _id: "6811428f9a85ca7a737cb5e1",
    number: 1203,
    item: "tradecard",
    isLocal: false,
    journey: {
      start: { country: "England", city: "London", coordinates: [498, 198] },
      end: { country: "France", city: "Paris", coordinates: [505, 210] },
    },
  },
  {
    _id: "6811428f9a85ca7a737cb5d9",
    number: 950,
    item: "postcard",
    isLocal: false,
  },
];

const numbers = (cards: any[]) => cards.map((card) => card.number);

describe("CardService.getJourneyCards", () => {
  let service: CardService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CardService();
    (CardModel.find as jest.Mock).mockImplementation((filter: any) => ({
      populate: () =>
        Promise.resolve(journeyCardsDb.filter((c) => matchesFilter(c, filter))),
    }));
  });

  describe("hasJourney", () => {
    it("returns only the cards that have a journey when hasJourney is true", async () => {
      const result = await service.getJourneyCards({ hasJourney: "true" }, {});

      expect(numbers(result)).toEqual([224, 951, 1203]);
    });

    it.each(["false", "yes", ""])(
      "ignores hasJourney %p and returns every card",
      async (hasJourney) => {
        const result = await service.getJourneyCards({ hasJourney }, {});

        expect(numbers(result)).toEqual([224, 950, 951, 1203]);
      },
    );

    it("returns every card when hasJourney is not given", async () => {
      const result = await service.getJourneyCards({}, {});

      expect(numbers(result)).toEqual([224, 950, 951, 1203]);
    });
  });

  describe("other filters", () => {
    it("still applies type alongside hasJourney", async () => {
      const result = await service.getJourneyCards(
        { type: "postcard", hasJourney: "true" },
        {},
      );

      expect(numbers(result)).toEqual([224, 951]);
    });
  });

  describe("order", () => {
    it("returns cards in card number order, whatever order the db returns", async () => {
      // the fixture stores 951 before 224, and 1203 before 950
      const result = await service.getJourneyCards({}, {});

      expect(numbers(journeyCardsDb)).toEqual([951, 224, 1203, 950]);
      expect(numbers(result)).toEqual([224, 950, 951, 1203]);
    });
  });

  describe("local journeys", () => {
    it("returns a local journey with isLocal and its own end position", async () => {
      const result = await service.getJourneyCards({ hasJourney: "true" }, {});
      const local = result.find((card) => card.number === 951);

      expect(local?.isLocal).toEqual(true);
      expect(local?.journey?.start.coordinates).toEqual([700, 330]);
      expect(local?.journey?.end.coordinates).toEqual([745, 318]);
    });
  });

  describe("errors", () => {
    it("propagates a db error to the caller", async () => {
      (CardModel.find as jest.Mock).mockImplementation(() => ({
        populate: () => Promise.reject(new Error("db down")),
      }));

      await expect(
        service.getJourneyCards({ hasJourney: "true" }, {}),
      ).rejects.toThrow("db down");
    });
  });
});
