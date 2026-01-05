/**
 * Magic Book 小程序 - 音频播放工具
 * 基于 wx.createInnerAudioContext 封装
 */

/**
 * 创建音频上下文
 * @param {string} src - 音频 URL（支持网络地址和 base64 data URL）
 * @returns {InnerAudioContext}
 */
export function createAudioContext(src) {
  const audioContext = wx.createInnerAudioContext();

  // 处理 Data URL（小程序不直接支持，需要先保存为临时文件）
  if (src && src.startsWith('data:')) {
    try {
      // 提取 base64 数据
      const base64Data = src.split(',')[1];
      if (!base64Data) {
        console.error('无效的 data URL');
        audioContext.src = '';
        return audioContext;
      }

      // 转换为 ArrayBuffer
      const arrayBuffer = wx.base64ToArrayBuffer(base64Data);

      // 确定文件扩展名
      let ext = 'mp3';
      if (src.includes('audio/wav')) {
        ext = 'wav';
      } else if (src.includes('audio/pcm')) {
        ext = 'pcm';
      } else if (src.includes('audio/aac')) {
        ext = 'aac';
      }

      // 写入临时文件
      const fs = wx.getFileSystemManager();
      const tempFilePath = `${wx.env.USER_DATA_PATH}/temp_audio_${Date.now()}.${ext}`;

      fs.writeFileSync(tempFilePath, arrayBuffer, 'binary');
      audioContext.src = tempFilePath;

      // 播放结束后清理临时文件
      const originalOnEnded = audioContext.onEnded;
      audioContext.onEnded = function(callback) {
        originalOnEnded.call(audioContext, () => {
          // 清理临时文件
          try {
            fs.unlinkSync(tempFilePath);
          } catch (e) {
            console.warn('清理临时音频文件失败:', e);
          }
          // 执行原始回调
          if (typeof callback === 'function') {
            callback();
          }
        });
      };
    } catch (e) {
      console.error('处理 data URL 失败:', e);
      audioContext.src = '';
    }
  } else {
    // 网络 URL 直接使用
    audioContext.src = src || '';
  }

  return audioContext;
}

/**
 * 停止并销毁音频
 * @param {InnerAudioContext} audioContext
 */
export function stopAudio(audioContext) {
  if (audioContext) {
    try {
      audioContext.stop();
      audioContext.destroy();
    } catch (e) {
      console.warn('停止音频失败:', e);
    }
  }
}

/**
 * 简单音频播放（一次性，播放完自动销毁）
 * @param {string} src - 音频 URL
 * @returns {Promise<void>}
 */
export function playAudio(src) {
  return new Promise((resolve, reject) => {
    const audioContext = createAudioContext(src);

    audioContext.onEnded(() => {
      audioContext.destroy();
      resolve();
    });

    audioContext.onError((err) => {
      audioContext.destroy();
      reject(err);
    });

    audioContext.play();
  });
}

/**
 * 播放系统提示音
 * @param {'success'|'fail'|'notification'} type - 提示音类型
 */
export function playSystemSound(type = 'success') {
  try {
    // 小程序内置的震动反馈
    if (type === 'success') {
      wx.vibrateShort({ type: 'light' });
    } else if (type === 'fail') {
      wx.vibrateShort({ type: 'heavy' });
    } else {
      wx.vibrateShort({ type: 'medium' });
    }
  } catch (e) {
    // 忽略震动失败
  }
}

export default {
  createAudioContext,
  stopAudio,
  playAudio,
  playSystemSound,
};
