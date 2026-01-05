/**
 * Magic Book 小程序配置
 * 环境配置：dev | staging | prod
 */

const env = 'dev';

// 本机局域网 IP（真机调试需要使用局域网 IP）
const LOCAL_IP = '192.168.50.242';

const configs = {
  dev: {
    // 真机调试使用局域网 IP，模拟器可用 localhost
    // 后端端口：start-all.sh 模式使用 13000
    baseUrl: `http://${LOCAL_IP}:13000`,
    isMock: false,
  },
  staging: {
    baseUrl: 'https://staging-api.magicbook.example.com',
    isMock: false,
  },
  prod: {
    baseUrl: 'https://api.magicbook.example.com',
    isMock: false,
  },
};

export default configs[env];
