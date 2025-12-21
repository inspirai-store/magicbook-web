
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Book, Page, BookFormData } from "@yuni-ai/core";

export const generateStory = async (formData: BookFormData): Promise<Omit<Book, 'id'>> => {
  // Use process.env.API_KEY directly as per SDK guidelines
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const prompt = `为一名 ${formData.age} 岁的孩子创作一个 5-10 页的个性化中英双语绘本故事。
    孩子名字叫 ${formData.childName}。
    故事主题是 "${formData.theme}"，孩子喜欢 "${formData.interests}"。
    对于每一页，请提供：
    1. textCn: 故事内容的中文翻译 (2-3 句简单生动、适合儿童阅读)。
    2. textEn: 故事内容的英文翻译 (简单且与中文对应)。
    3. imagePrompt: 该页插图的详细视觉描述 (英文描述，用于 AI 绘画)。
    确保故事有明确的开头、中间和结尾。
    语气应温暖、富有感染力且充满魔力。
    请按指定的 JSON 格式输出。`;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          pages: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                textCn: { type: Type.STRING },
                textEn: { type: Type.STRING },
                imagePrompt: { type: Type.STRING }
              },
              required: ["textCn", "textEn", "imagePrompt"]
            }
          }
        },
        required: ["title", "pages"]
      }
    }
  });

  const storyData = JSON.parse(response.text || '{}');
  // Added missing createdAt property to resolve TypeScript error on line 49
  return {
    title: storyData.title || "奇妙的双语冒险",
    childName: formData.childName,
    theme: formData.theme,
    artStyle: formData.artStyle,
    pages: storyData.pages || [],
    createdAt: Date.now()
  };
};

export const generatePageImage = async (prompt: string, artStyle: string): Promise<string> => {
  // Use process.env.API_KEY directly as per SDK guidelines
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const fullPrompt = `${prompt} In a ${artStyle} children's book illustration style. Colorful, high-quality, friendly, and expressive characters. Suitable for children's storytelling.`;
  
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-image',
    contents: { parts: [{ text: fullPrompt }] },
    config: {
      imageConfig: {
        aspectRatio: "1:1"
      }
    }
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  
  throw new Error("No image generated");
};

export const generateAudio = async (text: string, voice: 'Kore' | 'Puck' = 'Kore'): Promise<string> => {
  // Use process.env.API_KEY directly as per SDK guidelines
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview-tts",
    contents: [{ parts: [{ text: text }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voice },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  return base64Audio || '';
};
