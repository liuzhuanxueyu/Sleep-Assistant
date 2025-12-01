// app.js
App({
  onLaunch() {
    // 初始化云开发环境
    if (wx.cloud) {
      wx.cloud.init({
        env: 'YOUR_CLOUD_ENV_ID',
        traceUser: true
      });
    }

    // 初始化主题
    this.initTheme()

    // 监听系统主题变化
    wx.onThemeChange((res) => {
      if (this.globalData.themeMode === 'system') {
        this.setTheme('system')
      }
    })

    // 登录
    wx.login({
      success: res => {
        console.log('登录成功', res.code)
      }
    })
  },

  globalData: {
    userInfo: null,
    theme: 'light', // 当前实际主题: 'light' | 'dark'
    themeMode: 'system' // 用户选择的模式: 'light' | 'dark' | 'system'
  },

  // 初始化主题
  initTheme() {
    const savedMode = wx.getStorageSync('themeMode') || 'system'
    this.globalData.themeMode = savedMode
    this.setTheme(savedMode)
  },

  // 设置主题
  setTheme(mode) {
    this.globalData.themeMode = mode
    wx.setStorageSync('themeMode', mode)

    let actualTheme = mode
    if (mode === 'system') {
      // 获取系统主题
      try {
        const systemInfo = wx.getSystemInfoSync()
        actualTheme = systemInfo.theme || 'light'
      } catch (e) {
        actualTheme = 'light'
      }
    }

    this.globalData.theme = actualTheme

    // 设置导航栏样式
    if (actualTheme === 'dark') {
      wx.setNavigationBarColor({
        frontColor: '#ffffff',
        backgroundColor: '#1e1b4b'
      })
    } else {
      wx.setNavigationBarColor({
        frontColor: '#000000',
        backgroundColor: '#ffffff'
      })
    }

    // 通知所有页面更新主题
    const pages = getCurrentPages()
    pages.forEach(page => {
      if (page.onThemeChange) {
        page.onThemeChange(actualTheme)
      } else if (page.setData) {
        page.setData({ theme: actualTheme })
      }
    })
  },

  // 获取当前主题
  getTheme() {
    return this.globalData.theme
  },

  // 获取主题模式
  getThemeMode() {
    return this.globalData.themeMode
  }
})
