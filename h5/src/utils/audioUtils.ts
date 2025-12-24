/**
 * 音频工具函数（复用自 book/utils/audioUtils.ts）
 */

/**
 * 播放音频（支持 data URL 和普通 URL）
 */
export async function playAudio(audioData: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const audio = new Audio(audioData);
      audio.onended = () => resolve();
      audio.onerror = (error) => reject(error);
      audio.play().catch(reject);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * 停止当前音频播放
 */
export function stopAudio(audio: HTMLAudioElement | null): void {
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
  }
}

/**
 * 创建音频实例
 */
export function createAudio(audioData: string): HTMLAudioElement {
  return new Audio(audioData);
}

