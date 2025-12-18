import { invokeLLM, type TextContent, type ImageContent } from "./_core/llm";

export interface MediaAnalysis {
  description: string;
  location?: string;
  activity?: string;
  mood?: string;
}

export interface NarrativeSegment {
  imageIndex: number; // Which image this segment describes (0-based)
  text: string; // The narrative text for this segment
  duration?: number; // Suggested duration in seconds (optional)
}

export interface StructuredNarrative {
  segments: NarrativeSegment[];
  fullText: string; // Complete narrative as one string
}

/**
 * Analyze media files (images/videos) and generate a travel story narrative
 * with segments mapped to specific images for synchronization
 * @param mediaUrls - Array of public URLs to images/videos
 * @param narrationStyle - Style of narration (e.g., "Jeremy Clarkson", "Krystyna Czubówna")
 * @returns Structured narrative with segments mapped to images
 */
export async function generateTravelNarrative(
  mediaUrls: string[],
  narrationStyle?: string,
  language: "en" | "pl" = "en"
): Promise<StructuredNarrative> {
  try {
    // Prepare style instruction
    let styleInstruction = "";
    if (narrationStyle) {
      const style = narrationStyle.toLowerCase();
      
      if (style.includes("clarkson") || style.includes("jeremy")) {
        styleInstruction = "Write in the style of Jeremy Clarkson - witty, dramatic, with British humor and unexpected comparisons. Use phrases like 'And on that bombshell...', make bold statements, and add dramatic pauses.";
      } else if (style.includes("czubówna") || style.includes("krystyna")) {
        styleInstruction = "Write in the style of Krystyna Czubówna - calm, authoritative documentary narration in Polish. Use poetic language, nature metaphors, and educational tone typical of nature documentaries.";
      } else if (style.includes("makłowicz") || style.includes("robert")) {
        styleInstruction = "Write in the style of Robert Makłowicz - elegant, culinary-focused narration in Polish. Use sophisticated vocabulary, food metaphors, and express genuine delight in discovering new places and flavors. Include phrases like 'Smacznego!'.";
      } else if (style.includes("attenborough") || style.includes("david")) {
        styleInstruction = "Write in the style of David Attenborough - calm, educational nature documentary narration. Use scientific precision, wonder at natural beauty, and gentle British accent phrasing. Make observations about the environment and wildlife.";
      } else if (style.includes("freeman") || style.includes("morgan")) {
        styleInstruction = "Write in the style of Morgan Freeman - deep, calm, authoritative voice with philosophical undertones. Use profound observations, speak with gravitas, and add inspirational touches.";
      } else if (style.includes("bourdain") || style.includes("anthony")) {
        styleInstruction = "Write in the style of Anthony Bourdain - raw, honest, street-smart narration. Use casual language, cultural observations, and don't shy away from gritty reality. Be authentic and unpretentious.";
      } else if (style.includes("herzog") || style.includes("werner")) {
        styleInstruction = "Write in the style of Werner Herzog - philosophical, existential, slightly dark narration with German accent influence. Contemplate the absurdity and beauty of existence. Use unexpected metaphors.";
      } else if (style.includes("irwin") || style.includes("steve")) {
        styleInstruction = "Write in the style of Steve Irwin - enthusiastic, adventurous, full of energy! Use Australian slang, express genuine excitement, and show passion for nature and adventure. Say 'Crikey!' and 'Beauty!'.";
      } else if (style.includes("tyson") || style.includes("neil")) {
        styleInstruction = "Write in the style of Neil deGrasse Tyson - scientific, inspiring, making complex ideas accessible. Use cosmic perspective, express wonder at the universe, and connect everyday experiences to grand scientific concepts.";
      } else if (style.includes("ramsay") || style.includes("gordon")) {
        styleInstruction = "Write in the style of Gordon Ramsay - intense, passionate, brutally honest with British flair. Use culinary metaphors, express strong opinions, and don't hold back. Can be harsh but always with purpose.";
      } else if (style.includes("szpakowski") || style.includes("dariusz")) {
        styleInstruction = "Write in the style of Dariusz Szpakowski - enthusiastic sports commentator narration in Polish. Use dramatic sports commentary phrases, build excitement, express genuine emotion. Include phrases like 'Niesamowite!', 'Fantastyczne!', and create suspense like in live sports broadcasts.";
      } else {
        styleInstruction = `Write in the style of ${narrationStyle} - capture their unique voice, tone, and characteristic phrases.`;
      }
    }

    const languageInstruction = language === "pl" 
      ? "Write the entire narrative in POLISH language. All text must be in Polish."
      : "Write the entire narrative in ENGLISH language. All text must be in English.";

    const systemPrompt = `You are a creative travel storyteller. Analyze the provided images/videos from a vacation or trip and create an engaging, entertaining narrative story.

${styleInstruction}

${languageInstruction}

Requirements:
- Create a cohesive story that connects all the images/videos IN THE ORDER THEY APPEAR
- Each image will be shown when you describe it, so describe them sequentially
- Make it entertaining and engaging
- Include vivid descriptions of what you see in each image
- Add emotional depth and personal touches
- Keep it between 200-400 words total
- Make it suitable for voice narration (avoid complex formatting)
- If you detect specific locations, landmarks, or activities, incorporate them naturally

IMPORTANT:
- Generate ONLY the narrative text that will be spoken by the narrator
- DO NOT include any technical instructions, notes about music, sound effects, or production notes
- DO NOT write things like "[music plays]", "[background music]", "add music here", etc.
- Write ONLY what should be spoken out loud
- The text you generate will be directly converted to speech, so include nothing but the actual narration

You MUST respond with a valid JSON object (and ONLY JSON, no other text) with this structure:
{
  "segments": [
    {"imageIndex": 0, "text": "Narrative for first image...", "duration": 10},
    {"imageIndex": 1, "text": "Narrative for second image...", "duration": 8}
  ]
}

Each segment should describe ONE image in order. The "duration" is estimated seconds to speak that text (roughly 2-3 seconds per sentence).`;

    // Prepare content array with text and images
    const content: Array<TextContent | ImageContent> = [
      { type: "text", text: systemPrompt }
    ];

    // Add all media URLs as images
    for (const url of mediaUrls) {
      content.push({
        type: "image_url",
        image_url: { url }
      });
    }

    const response = await invokeLLM({
      messages: [
        {
          role: "user",
          content
        }
      ]
    });

    const content_response = response.choices?.[0]?.message?.content;
    
    if (!content_response) {
      console.error("[DEBUG] Full response:", JSON.stringify(response, null, 2));
      throw new Error("No narrative generated from LLM");
    }

    // Parse JSON response
    let narrativeData: { segments: NarrativeSegment[] };
    if (typeof content_response === "string") {
      // Extract JSON from response (in case there's extra text)
      const jsonMatch = content_response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        console.error("[DEBUG] Could not find JSON in response:", content_response);
        throw new Error("Invalid response format - no JSON found");
      }
      narrativeData = JSON.parse(jsonMatch[0]);
    } else {
      console.error("[DEBUG] Unexpected content type:", typeof content_response);
      throw new Error("Unexpected response format from LLM");
    }

    // Validate and construct full text
    if (!narrativeData.segments || !Array.isArray(narrativeData.segments)) {
      console.error("[DEBUG] Invalid narrative data:", narrativeData);
      throw new Error("Invalid narrative structure returned from LLM");
    }

    const fullText = narrativeData.segments.map(s => s.text).join(" ");

    return {
      segments: narrativeData.segments,
      fullText
    };
  } catch (error: any) {
    console.error("Error generating narrative with LLM:", error.message);
    if (error.response?.data) {
      console.error("API error details:", error.response.data);
    }
    throw new Error("Failed to generate travel narrative");
  }
}
