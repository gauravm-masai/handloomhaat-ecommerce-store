import { describe, expect, it } from "vitest";
import { cleanCoords, matchState, parseReverse } from "@/modules/location/rules";

describe("location rules", () => {
  it("rounds coordinates and refuses anything outside India or not a number", () => {
    expect(cleanCoords(13.082712345, 80.270718)).toEqual({ lat: 13.0827, lon: 80.2707 });
    expect(cleanCoords(51.5, -0.12)).toBeNull();
    expect(cleanCoords("13", 80)).toBeNull();
    expect(cleanCoords(NaN, 80)).toBeNull();
    expect(cleanCoords(undefined, undefined)).toBeNull();
  });

  it("matches the states the store ships to, including old and short names", () => {
    expect(matchState("Tamil Nadu")).toBe("Tamil Nadu");
    expect(matchState("  tamil nadu ")).toBe("Tamil Nadu");
    expect(matchState("NCT of Delhi")).toBe("Delhi");
    expect(matchState("Orissa")).toBe("Odisha");
    expect(matchState("Jammu & Kashmir")).toBe("Jammu and Kashmir");
    expect(matchState("Texas")).toBe("");
    expect(matchState(7)).toBe("");
  });

  it("reads city, state and PIN code from an Indian address", () => {
    expect(parseReverse({ address: { country_code: "in", city: "Chennai", state: "Tamil Nadu", postcode: "600 001" } })).toEqual({ city: "Chennai", state: "Tamil Nadu", pincode: "600001" });
    expect(parseReverse({ address: { country_code: "in", village: "Pochampally", state_district: "Yadadri", state: "Telangana", postcode: "508284" } })).toEqual({ city: "Pochampally", state: "Telangana", pincode: "508284" });
  });

  it("leaves a part empty when it is missing or unusable, and gives nothing outside India", () => {
    expect(parseReverse({ address: { country_code: "in", town: "Ilkal", state: "Karnataka", postcode: "ABC" } })).toEqual({ city: "Ilkal", state: "Karnataka", pincode: "" });
    expect(parseReverse({ address: { country_code: "in" } })).toBeNull();
    expect(parseReverse({ address: { country_code: "gb", city: "London", postcode: "SW1A 1AA" } })).toBeNull();
    expect(parseReverse(null)).toBeNull();
    expect(parseReverse({ error: "Unable to geocode" })).toBeNull();
  });

  it("strips odd characters from a city name", () => {
    expect(parseReverse({ address: { country_code: "in", city: "Pune <script>", state: "Maharashtra" } })?.city).toBe("Pune script");
  });
});
