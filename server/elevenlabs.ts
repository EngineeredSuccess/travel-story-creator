import axios from "axios";

const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const ELEVENLABS_API_URL = "https://api.elevenlabs.io/v1";

export interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category: string;
  labels?: Record<string, string>;
  description?: string;
  preview_url?: string;
}

export interface ElevenLabsVoicesResponse {
  voices: ElevenLabsVoice[];
}

/**
 * Fetch available voices from ElevenLabs
 */
export async function getElevenLabsVoices(): Promise<ElevenLabsVoice[]> {
  try {
    const response = await axios.get<ElevenLabsVoicesResponse>(
      `${ELEVENLABS_API_URL}/voices`,
      {
        headers: {
          "xi-api-key": ELEVENLABS_API_KEY,
        },
      }
    );

    return response.data.voices;
  } catch (error: any) {
    console.error("Error fetching ElevenLabs voices:", error.response?.data || error.message);
    throw new Error("Failed to fetch ElevenLabs voices");
  }
}

/**
 * Convert text to speech using ElevenLabs
 * @param text - The text to convert to speech
 * @param voiceId - The voice ID to use
 * @param language - Language code ("en" or "pl")
 * @returns Audio buffer
 */
/**
 * Generate audio for multiple narrative segments
 * @param segments - Array of narrative segments with text
 * @param voiceId - The voice ID to use
 * @param language - Language code ("en" or "pl")
 * @returns Array of audio buffers, one for each segment
 */
export async function generateSegmentedAudio(
  segments: Array<{ text: string }>,
  voiceId: string,
  language: "en" | "pl" = "en"
): Promise<Buffer[]> {
  const audioBuffers: Buffer[] = [];
  
  for (let i = 0; i < segments.length; i++) {
    console.log(`[ElevenLabs] Generating audio for segment ${i + 1}/${segments.length}`);
    const buffer = await textToSpeech(segments[i].text, voiceId, language);
    audioBuffers.push(buffer);
  }
  
  console.log(`[ElevenLabs] Generated ${audioBuffers.length} audio segments`);
  return audioBuffers;
}

export async function textToSpeech(text: string, voiceId: string, language: "en" | "pl" = "en"): Promise<Buffer> {
  try {
    const response = await axios.post(
      `${ELEVENLABS_API_URL}/text-to-speech/${voiceId}`,
      {
        text,
        model_id: "eleven_multilingual_v2",
        language_code: language === "pl" ? "pl" : "en",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      },
      {
        headers: {
          "xi-api-key": ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
        },
        responseType: "arraybuffer",
      }
    );

    return Buffer.from(response.data);
  } catch (error: any) {
    console.error("Error converting text to speech:", error.response?.data || error.message);
    throw new Error("Failed to convert text to speech");
  }
}
