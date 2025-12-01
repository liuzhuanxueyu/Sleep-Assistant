// pages/envCheck/envCheck.js
const db = wx.cloud.database()

Page({
  data: {
    isChecking: false,
    checkCompleted: false,
    checkDuration: 30,
    countdown: 30,
    countdownText: '30',
    timer: null,
    
    // 检测结果
    avgVolume: 0,
    maxVolume: 0,
    noiseLevel: '',
    noiseLevelText: '',
    noiseScore: 0,
    suggestions: [],
    
    // 录音管理器
    recorderManager: null,
    
    // 历史记录
    historyRecords: []
  },

  onLoad() {
    this.initRecorder()
    this.loadHistory()
  },

  onUnload() {
    this.stopCheck()
  },

  /**
   * 初始化录音管理器
   */
  initRecorder() {
    const recorderManager = wx.getRecorderManager()
    
    recorderManager.onStart(() => {
      console.log('录音开始')
    })
    
    recorderManager.onError((err) => {
      console.error('录音错误：', err)
      this.stopCheck()
      wx.showToast({
        title: '录音失败，请检查权限',
        icon: 'none'
      })
    })
    
    recorderManager.onFrameRecorded((res) => {
      if (res.frameBuffer) {
        // 分析音频帧
        this.analyzeAudioFrame(res.frameBuffer)
      }
    })
    
    this.setData({ recorderManager })
  },

  /**
   * 开始环境检测
   */
  startCheck() {
    wx.authorize({
      scope: 'scope.record',
      success: () => {
        this.beginRecording()
      },
      fail: () => {
        wx.showModal({
          title: '需要录音权限',
          content: '环境检测需要使用麦克风来分析噪音水平，请授权使用',
          confirmText: '去设置',
          success: (res) => {
            if (res.confirm) {
              wx.openSetting()
            }
          }
        })
      }
    })
  },

  /**
   * 开始录音
   */
  beginRecording() {
    // 重置数据
    this.volumeData = []
    
    this.setData({
      isChecking: true,
      checkCompleted: false,
      countdown: this.data.checkDuration,
      countdownText: String(this.data.checkDuration),
      avgVolume: 0,
      maxVolume: 0
    })
    
    // 开始录音
    const recorderManager = this.data.recorderManager
    recorderManager.start({
      duration: this.data.checkDuration * 1000,
      sampleRate: 16000,
      numberOfChannels: 1,
      encodeBitRate: 48000,
      format: 'pcm',
      frameSize: 10 // 每10KB触发一次onFrameRecorded
    })
    
    // 倒计时
    const timer = setInterval(() => {
      let countdown = this.data.countdown - 1
      
      if (countdown <= 0) {
        clearInterval(timer)
        this.completeCheck()
      } else {
        this.setData({
          countdown,
          countdownText: String(countdown)
        })
      }
    }, 1000)
    
    this.setData({ timer })
  },

  /**
   * 分析音频帧
   */
  analyzeAudioFrame(frameBuffer) {
    // 将ArrayBuffer转换为Int16Array
    const dataView = new Int16Array(frameBuffer)
    
    // 计算RMS（均方根值）
    let sum = 0
    for (let i = 0; i < dataView.length; i++) {
      sum += dataView[i] * dataView[i]
    }
    const rms = Math.sqrt(sum / dataView.length)
    
    // 转换为分贝值（简化计算）
    // 使用参考值进行归一化
    const dbValue = 20 * Math.log10(rms / 32768 + 0.0001) + 90
    const normalizedDb = Math.max(0, Math.min(100, dbValue))
    
    // 存储数据
    if (!this.volumeData) this.volumeData = []
    this.volumeData.push(normalizedDb)
    
    // 更新实时显示
    const maxVolume = Math.max(this.data.maxVolume, normalizedDb)
    this.setData({ maxVolume: Math.round(maxVolume) })
  },

  /**
   * 停止检测
   */
  stopCheck() {
    if (this.data.recorderManager) {
      this.data.recorderManager.stop()
    }
    
    if (this.data.timer) {
      clearInterval(this.data.timer)
    }
    
    this.setData({
      isChecking: false,
      timer: null
    })
  },

  /**
   * 完成检测
   */
  completeCheck() {
    this.stopCheck()
    
    // 计算结果
    const volumeData = this.volumeData || []
    
    if (volumeData.length === 0) {
      wx.showToast({
        title: '检测数据不足',
        icon: 'none'
      })
      return
    }
    
    // 计算平均值和最大值
    const avgVolume = volumeData.reduce((a, b) => a + b, 0) / volumeData.length
    const maxVolume = Math.max(...volumeData)
    
    // 计算噪音评分（0-100，越高越安静）
    let noiseScore = 0
    if (avgVolume < 30) {
      noiseScore = 95
    } else if (avgVolume < 40) {
      noiseScore = 85
    } else if (avgVolume < 50) {
      noiseScore = 70
    } else if (avgVolume < 60) {
      noiseScore = 50
    } else {
      noiseScore = Math.max(0, 100 - avgVolume)
    }
    
    // 确定噪音等级
    let noiseLevel = ''
    let noiseLevelText = ''
    let suggestions = []
    
    if (avgVolume < 30) {
      noiseLevel = 'excellent'
      noiseLevelText = '非常安静'
      suggestions = ['环境非常适合睡眠', '保持当前状态即可']
    } else if (avgVolume < 40) {
      noiseLevel = 'good'
      noiseLevelText = '较安静'
      suggestions = ['环境适合睡眠', '可以考虑关闭不必要的电器']
    } else if (avgVolume < 50) {
      noiseLevel = 'normal'
      noiseLevelText = '一般'
      suggestions = ['建议使用耳塞', '关闭窗户减少外界噪音', '检查是否有持续的噪音源']
    } else if (avgVolume < 60) {
      noiseLevel = 'warning'
      noiseLevelText = '较吵'
      suggestions = ['强烈建议使用耳塞或白噪音', '关闭窗户和门', '移除或关闭噪音源', '考虑使用隔音设备']
    } else {
      noiseLevel = 'bad'
      noiseLevelText = '很吵'
      suggestions = ['环境不适合睡眠', '必须采取隔音措施', '考虑更换睡眠环境', '使用白噪音掩盖噪音']
    }
    
    this.setData({
      checkCompleted: true,
      avgVolume: Math.round(avgVolume),
      maxVolume: Math.round(maxVolume),
      noiseLevel,
      noiseLevelText,
      noiseScore,
      suggestions
    })
    
    // 保存记录
    this.saveRecord({
      avgVolume: Math.round(avgVolume),
      maxVolume: Math.round(maxVolume),
      noiseScore,
      noiseLevel,
      date: this.formatDate(new Date()),
      time: this.formatTime(new Date())
    })
  },

  /**
   * 保存检测记录
   */
  async saveRecord(record) {
    try {
      // 保存到本地存储
      let history = wx.getStorageSync('envCheckHistory') || []
      history.unshift(record)
      
      // 只保留最近30条记录
      if (history.length > 30) {
        history = history.slice(0, 30)
      }
      
      wx.setStorageSync('envCheckHistory', history)
      this.loadHistory()
      
    } catch (error) {
      console.error('保存记录失败：', error)
    }
  },

  /**
   * 加载历史记录
   */
  loadHistory() {
    try {
      const history = wx.getStorageSync('envCheckHistory') || []
      this.setData({ historyRecords: history.slice(0, 5) })
    } catch (error) {
      console.error('加载历史失败：', error)
    }
  },

  /**
   * 重新检测
   */
  recheck() {
    this.setData({
      checkCompleted: false,
      avgVolume: 0,
      maxVolume: 0,
      noiseScore: 0,
      noiseLevel: '',
      noiseLevelText: '',
      suggestions: []
    })
  },

  /**
   * 格式化日期
   */
  formatDate(date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  /**
   * 格式化时间
   */
  formatTime(date) {
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    return `${hours}:${minutes}`
  }
})



