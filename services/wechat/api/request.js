/**
 * Magic Book 小程序 - API 请求封装
 * 基于 wx.request 封装，支持 GET/POST 请求
 */

import config from '~/config';

const { baseUrl } = config;

/**
 * 统一请求封装
 * @param {string} url - 请求路径
 * @param {string} method - 请求方法
 * @param {object} data - 请求数据
 * @returns {Promise}
 */
function request(url, method = 'GET', data = {}) {
  const header = {
    'Content-Type': 'application/json',
  };

  // 获取 C 端用户 token
  const token = wx.getStorageSync('c_user_token');
  if (token) {
    header.Authorization = `Bearer ${token}`;
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: baseUrl + url,
      method,
      data,
      dataType: 'json',
      header,
      success(res) {
        // 使用 statusCode 而不是 code
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
        } else if (res.statusCode === 401 || res.statusCode === 403) {
          // 认证失败，清除 token
          wx.removeStorageSync('c_user_token');
          reject({
            status: res.statusCode,
            message: '认证失败，请重新登录',
            data: res.data,
          });
        } else {
          reject({
            status: res.statusCode,
            message: res.data?.error || res.data?.message || '请求失败',
            data: res.data,
          });
        }
      },
      fail(err) {
        reject({
          status: 0,
          message: err.errMsg || '网络错误',
        });
      },
    });
  });
}

/**
 * GET 请求
 * @param {string} url - 请求路径
 * @param {object} params - 查询参数
 * @returns {Promise}
 */
export function get(url, params = {}) {
  // 构建查询字符串
  const queryString = Object.entries(params)
    .filter(([_, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const fullUrl = queryString ? `${url}?${queryString}` : url;
  return request(fullUrl, 'GET');
}

/**
 * POST 请求
 * @param {string} url - 请求路径
 * @param {object} data - 请求体
 * @returns {Promise}
 */
export function post(url, data = {}) {
  return request(url, 'POST', data);
}

/**
 * PUT 请求
 * @param {string} url - 请求路径
 * @param {object} data - 请求体
 * @returns {Promise}
 */
export function put(url, data = {}) {
  return request(url, 'PUT', data);
}

/**
 * DELETE 请求
 * @param {string} url - 请求路径
 * @returns {Promise}
 */
export function del(url) {
  return request(url, 'DELETE');
}

/**
 * 设置 C 端用户 Token
 * @param {string|null} token
 */
export function setToken(token) {
  if (token) {
    wx.setStorageSync('c_user_token', token);
  } else {
    wx.removeStorageSync('c_user_token');
  }
}

/**
 * 获取 C 端用户 Token
 * @returns {string|null}
 */
export function getToken() {
  return wx.getStorageSync('c_user_token') || null;
}

export default request;
