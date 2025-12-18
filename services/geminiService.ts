
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { GestureResult, Language } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const recognizeGesture = async (base64Image: string, targetLanguage: Language): Promise<GestureResult> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          parts: [
            {
              inlineData: {
                mimeType: "image/jpeg",
                data: base64Image,
              },
            },
            {
              text: `Identify the hand gesture in this image. If it represents a common sign (like Hello, Peace, Victory, Toilet, Yes, No, Thanks), name it. Provide the response in JSON format with 'english' (the word) and 'translation' (the translation of the word into ${targetLanguage}).`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            english: {
              type: Type.STRING,
              description: "The identified gesture word in English.",
            },
            translation: {
              type: Type.STRING,
              description: `The translation of the English word into ${targetLanguage}.`,
            },
          },
          required: ["english", "translation"],
        },
      },
    });

    const result = JSON.parse(response.text || "{}");
    return {
      english: result.english || "Unknown",
      translation: result.translation || "...",
      targetLanguage,
    };
  } catch (error) {
    console.error("Error recognizing gesture:", error);
    throw new Error("Failed to recognize gesture. Please try again.");
  }
};

export const generateSpeech = async (text: string, language: string): Promise<string> => {
  try {
    const prompt = `Speak this clearly and naturally in ${language}: ${text}`;
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: prompt }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            // Using a versatile voice for multi-language clarity
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("No audio data received");
    return base64Audio;
  } catch (error) {
    console.error("Error generating speech:", error);
    throw error;
  }
};
