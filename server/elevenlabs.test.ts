import { describe, expect, it } from "vitest";
import axios from "axios";

describe("ElevenLabs API Key Validation", () => {
  it("should successfully validate ElevenLabs API key by fetching voices", async () => {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    
    expect(apiKey).toBeDefined();
    expect(apiKey).not.toBe("");

    try {
      const response = await axios.get("https://api.elevenlabs.io/v1/voices", {
        headers: {
          "xi-api-key": apiKey,
        },
      });

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty("voices");
      expect(Array.isArray(response.data.voices)).toBe(true);
    } catch (error: any) {
      if (error.response?.status === 401) {
        throw new Error("Invalid ElevenLabs API key. Please check your credentials.");
      }
      throw error;
    }
  }, 15000);
});
