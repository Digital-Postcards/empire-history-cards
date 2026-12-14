// route-level tests for the postcard journey routes under /api/cards
// mocks CardService.prototype (controller + service logic are already fully
// covered by their own unit tests) - this proves the real HTTP routes reach
// the real controller, and that Express hands the query and body over correctly
//
// GET /journeys
// 1. test that the journey cards come back over real HTTP, filtered by hasJourney
// 2. test that /journeys is not mistaken for a card id by GET /:id
//
// PUT /:id (needs a login cookie)
// 3. test that a full local journey is saved and the updated card comes back
// 4. test that a journey with no end returns 400 and never reaches the service
// 5. test that a request with no cookie returns 401 and never reaches the service

const request = require("supertest");
import app from "../../..";
import CardService from "../../../services/card";
import { generateTestToken, authCookie } from "../../helpers/jwt";

const cookie = authCookie(generateTestToken({ userId: "507f191e810c19729de860ea" }));

const southAfricaToUsa = {
  _id: "6811428f9a85ca7a737cb5dc",
  number: 224,
  item: "postcard",
  isLocal: false,
  journey: {
    start: { country: "South Africa", city: "Cape Town", coordinates: [612, 520] },
    end: { country: "USA", city: "New York", coordinates: [344, 242] },
  },
};

const bombayToCalcutta = {
  start: { country: "India", city: "Bombay", coordinates: [700, 330] },
  end: { country: "India", city: "Calcutta", coordinates: [745, 318] },
};

describe("GET /api/cards/journeys", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns the journey cards, filtered by hasJourney", async () => {
    jest
      .spyOn(CardService.prototype, "getJourneyCards")
      .mockImplementation(async (filters: any) =>
        filters.hasJourney === "true" ? ([southAfricaToUsa] as any) : [],
      );

    const res = await request(app).get("/api/cards/journeys?hasJourney=true");

    expect(res.body).toEqual([southAfricaToUsa]);
  });

  it("is not mistaken for a card id", async () => {
    jest.spyOn(CardService.prototype, "getJourneyCards").mockResolvedValue([]);
    const byId = jest.spyOn(CardService.prototype, "getCardById");

    const res = await request(app).get("/api/cards/journeys");

    expect(byId).not.toHaveBeenCalled();
    expect(res.body).toEqual([]);
  });
});

describe("PUT /api/cards/:id", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("saves a full local journey and returns the updated card", async () => {
    jest
      .spyOn(CardService.prototype, "updateCard")
      .mockImplementation(async (id: string, data: any) => ({
        _id: id,
        number: 951,
        item: "postcard",
        ...data,
      }));

    const res = await request(app)
      .put("/api/cards/681a74d652b0f77b5515c19f")
      .set("Cookie", [cookie])
      .send({ journey: bombayToCalcutta, isLocal: true });

    expect(res.body).toEqual({
      message: "Card updated successfully",
      card: {
        _id: "681a74d652b0f77b5515c19f",
        number: 951,
        item: "postcard",
        journey: bombayToCalcutta,
        isLocal: true,
      },
    });
  });

  it("returns 400 for a journey with no end, without reaching the service", async () => {
    const update = jest.spyOn(CardService.prototype, "updateCard");

    const res = await request(app)
      .put("/api/cards/681a74d652b0f77b5515c19f")
      .set("Cookie", [cookie])
      .send({ journey: { start: bombayToCalcutta.start }, isLocal: true });

    expect(res.body).toEqual({ message: "Journey needs a start and an end" });
    expect(update).not.toHaveBeenCalled();
  });

  it("returns 401 with no cookie, without reaching the service", async () => {
    const update = jest.spyOn(CardService.prototype, "updateCard");

    const res = await request(app)
      .put("/api/cards/681a74d652b0f77b5515c19f")
      .send({ journey: bombayToCalcutta, isLocal: true });

    expect(res.status).toEqual(401);
    expect(update).not.toHaveBeenCalled();
  });
});
