// unit tests for the MapController journey handlers
//
// No spies. MapService is module-mocked and backed by a small in-memory
// store, so every assertion is toEqual on res.body or on what actually ended
// up in that store.
//
// getJourneys
//  1. returns every journey card from the service
//  2. returns a generic message when the service throws
// getJourneyByNumber
//  3. returns the card with that number
//  4. returns "Card not found" when no card has that number
//  5. rejects a number that isn't plain digits, like 1e3
// updateJourney
//  6. saves the journey and returns the updated card
//  7. rejects a journey with no end, and the card is left alone
//  8. rejects a journey with no start, and the card is left alone
// 9. rejects a number that isn't plain digits, and the card is left alone
// 10. returns "Card not found" when no card has that number
// 11. explains what's missing when mongoose rejects a stop

import { MapController } from "../../../controllers/mapController";
import MapService from "../../../services/map";
import { mockRes } from "../../helpers/mockRes";

jest.mock("../../../services/map");

let cardsDb: any[];

function freshCards() {
  return [
    {
      _id: "6811428f9a85ca7a737cb5dc",
      number: 224,
      item: "postcard",
      isLocal: false,
      journey: {
        start: {
          country: "South Africa",
          city: "Cape Town",
          coordinates: [612, 520],
        },
        via: [],
        end: { country: "USA", city: "New York", coordinates: [344, 242] },
      },
    },
    {
      _id: "681a74d652b0f77b5515c19f",
      number: 951,
      item: "postcard",
      isLocal: false,
    },
  ];
}

const bombayToCalcutta = {
  start: { country: "India", city: "Bombay", coordinates: [700, 330] },
  end: { country: "India", city: "Calcutta", coordinates: [745, 318] },
};

function installMapServiceFake() {
  cardsDb = freshCards();
  const svc = MapService.prototype as any;

  svc.getJourneys.mockImplementation(async () =>
    cardsDb.filter((c) => c.journey),
  );

  svc.getJourneyByNumber.mockImplementation(
    async (number: number) => cardsDb.find((c) => c.number === number) ?? null,
  );

  svc.updateJourney.mockImplementation(
    async (number: number, journey: any, isLocal: boolean) => {
      const card = cardsDb.find((c) => c.number === number);
      if (!card) return null;
      Object.assign(card, { journey, isLocal });
      return card;
    },
  );
}

const unchanged = () => JSON.parse(JSON.stringify(cardsDb));

describe("MapController journeys", () => {
  let controller: MapController;

  beforeEach(() => {
    jest.clearAllMocks();
    installMapServiceFake();
    controller = new MapController();
  });

  describe("getJourneys", () => {
    it("returns every journey card from the service", async () => {
      const res = mockRes();

      await controller.getJourneys({} as any, res);

      expect(res.body).toEqual([cardsDb[0]]);
    });

    it("returns a generic message when the service throws", async () => {
      (MapService.prototype as any).getJourneys.mockRejectedValue(
        new Error("db down"),
      );
      const res = mockRes();

      await controller.getJourneys({} as any, res);

      expect(res.body).toEqual({ message: "Error fetching journeys" });
    });
  });

  describe("getJourneyByNumber", () => {
    it("returns the card with that number", async () => {
      const res = mockRes();

      await controller.getJourneyByNumber(
        { params: { number: "224" } } as any,
        res,
      );

      expect(res.body).toEqual(cardsDb[0]);
    });

    it("returns Card not found when no card has that number", async () => {
      const res = mockRes();

      await controller.getJourneyByNumber(
        { params: { number: "9999" } } as any,
        res,
      );

      expect(res.body).toEqual({ message: "Card not found" });
    });

    it.each(["0x10", "-5", "12.5", "abc"])(
      "rejects %p, which isn't plain digits",
      async (number) => {
        const res = mockRes();

        await controller.getJourneyByNumber({ params: { number } } as any, res);

        expect(res.body).toEqual({
          message: "Card number must be a whole number",
        });
      },
    );
  });

  describe("updateJourney", () => {
    const saveReq = (number: string, body: any) =>
      ({ params: { number }, body }) as any;

    it("saves the journey and returns the updated card", async () => {
      const res = mockRes();

      await controller.updateJourney(
        saveReq("951", { journey: bombayToCalcutta, isLocal: true }),
        res,
      );

      expect(res.body).toEqual(cardsDb[1]);
      expect(cardsDb[1].journey).toEqual(bombayToCalcutta);
      expect(cardsDb[1].isLocal).toEqual(true);
    });

    it.each([
      ["end", { start: bombayToCalcutta.start }],
      ["start", { end: bombayToCalcutta.end }],
    ])(
      "rejects a journey with no %s, and the card is left alone",
      async (_, journey) => {
        const before = unchanged();
        const res = mockRes();

        await controller.updateJourney(saveReq("951", { journey }), res);

        expect(res.body).toEqual({
          message: "Journey needs a start and an end",
        });
        expect(cardsDb).toEqual(before);
      },
    );

    it("rejects a number that isn't plain digits, and the card is left alone", async () => {
      const before = unchanged();
      const res = mockRes();

      await controller.updateJourney(
        saveReq("1e3", { journey: bombayToCalcutta }),
        res,
      );

      expect(res.body).toEqual({
        message: "Card number must be a whole number",
      });
      expect(cardsDb).toEqual(before);
    });

    it("returns Card not found when no card has that number", async () => {
      const res = mockRes();

      await controller.updateJourney(
        saveReq("9999", { journey: bombayToCalcutta }),
        res,
      );

      expect(res.body).toEqual({ message: "Card not found" });
    });

    it("explains what's missing when mongoose rejects a stop", async () => {
      const invalid = new Error("journey.start.country: Path is required");
      invalid.name = "ValidationError";
      (MapService.prototype as any).updateJourney.mockRejectedValue(invalid);
      const res = mockRes();

      await controller.updateJourney(
        saveReq("951", { journey: bombayToCalcutta }),
        res,
      );

      expect(res.body).toEqual({
        message: "Each stop needs a country and coordinates",
      });
    });
  });
});
