import { GoogleGenAI, Type, Modality } from "@google/genai";
import { 
  Book, 
  BookFormData,
  StoryType,
  EmotionTone,
  EduTheme,
  CharacterType,
  SceneSetting 
} from "@yuni-ai/core";

// 故事类型映射（中文描述）
const storyTypeMap: Record<StoryType, string> = {
  adventure: '冒险故事，充满探索与发现',
  education: '教育故事，传递知识与道理',
  bedtime: '睡前故事，温馨舒缓助眠',
  fable: '寓言故事，蕴含深刻寓意',
};

// 情感色调映射
const emotionToneMap: Record<EmotionTone, string> = {
  warm: '温馨治愈，充满温暖与关爱',
  brave: '勇敢坚强，激励面对挑战',
  funny: '搞笑欢乐，轻松愉快的氛围',
  inspiring: '励志成长，激发向上的力量',
};

// 教育主题映射
const eduThemeMap: Record<EduTheme, string> = {
  kindness: '友善待人，学会关心和帮助他人',
  honesty: '诚实守信，做一个有信用的人',
  courage: '勇于挑战，不惧困难敢于尝试',
  sharing: '乐于分享，体会分享的快乐',
};

// 角色类型映射
const characterTypeMap: Record<CharacterType, string> = {
  animal: '可爱的小动物（如兔子、小熊、小猫等）',
  human: '活泼的小朋友',
  fantasy: '奇幻生物（如独角兽、小精灵、小龙等）',
  robot: '友善的机器人或AI伙伴',
};

// 场景设定映射
const sceneSettingMap: Record<SceneSetting, string> = {
  forest: '神秘的森林，有参天大树和可爱的林间动物',
  city: '繁华的都市，有高楼大厦和热闹的街道',
  space: '浩瀚的太空，有璀璨星河和神奇星球',
  ocean: '蔚蓝的海洋，有美丽珊瑚和海洋生物',
  magic: '奇幻的魔法世界，有魔法城堡和神奇法术',
};

/**
 * 构建 AI 生成故事的提示词
 */
const buildStoryPrompt = (formData: BookFormData): string => {
  const pageCount = formData.pageCount || '8';
  const storyType = formData.storyType || 'adventure';
  const emotionTone = formData.emotionTone || 'warm';
  const eduTheme = formData.eduTheme || 'kindness';
  const characterType = formData.characterType || 'animal';
  const sceneSetting = formData.sceneSetting || 'forest';

  return `请为 ${formData.age} 岁的儿童创作一个 ${pageCount} 页的中英双语绘本故事。

【故事设定】
- 核心主题：${formData.theme}
- 故事类型：${storyTypeMap[storyType]}
- 情感基调：${emotionToneMap[emotionTone]}
- 教育价值：${eduThemeMap[eduTheme]}

【角色与场景】
- 主角类型：${characterTypeMap[characterType]}
- 场景环境：${sceneSettingMap[sceneSetting]}
${formData.interests ? `- 额外元素：${formData.interests}` : ''}

【创作要求】
1. 故事结构完整，有清晰的开头、发展、高潮和结尾
2. 语言简洁生动，适合儿童理解和阅读
3. 每页 2-3 句话，富有节奏感和画面感
4. 自然融入教育主题，不要说教
5. 角色形象鲜明可爱，场景描写生动

【输出要求】
为每一页提供：
1. textCn: 中文故事内容（2-3 句）
2. textEn: 对应的英文翻译（简单易懂）
3. imagePrompt: 该页插图的详细英文描述（用于 AI 绘画，包含角色动作、表情、场景细节）

请按指定的 JSON 格式输出，确保生成恰好 ${pageCount} 页内容。`;
};

export const generateStory = async (formData: BookFormData): Promise<Omit<Book, 'id'>> => {
  // Use process.env.API_KEY directly as per SDK guidelines
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const prompt = buildStoryPrompt(formData);
  const pageCount = parseInt(formData.pageCount || '8', 10);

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
            },
            minItems: pageCount,
            maxItems: pageCount
          }
        },
        required: ["title", "pages"]
      }
    }
  });

  const storyData = JSON.parse(response.text || '{}');
  return {
    title: storyData.title || `${formData.theme}的奇妙故事`,
    theme: formData.theme,
    artStyle: formData.artStyle,
    age: formData.age,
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
