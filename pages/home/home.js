// pages/home/home.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    isSleeping: false,        // 是否正在睡眠
    isWaiting: false,         // 是否在等待倒计时
    sleepStartTime: '',       // 开始睡眠时间（显示用）
    sleepStartTimestamp: 0,   // 开始睡眠时间戳
    sleepDuration: '00:00:00', // 已睡眠时长（显示用，精确到秒）
    timer: null,              // 计时器
    countdownTimer: null,     // 倒计时器
    countdownSeconds: 0,      // 倒计时秒数
    countdownText: '',        // 倒计时文本
    delayMinutes: 10,         // 延迟分钟数（默认10分钟）
    recentRecords: [],        // 最近记录
    alarmHours: 0,           // 闹钟倒计时（小时）
    alarmMinutes: 30,        // 闹钟倒计时（分钟）
    alarmEnabled: false,      // 闹钟是否启用
    alarmVibrate: true,       // 是否震动
    alarmSound: true,         // 是否铃声
    alarmTimer: null,         // 闹钟定时器
    alarmCountdownTimer: null, // 闹钟倒计时定时器
    alarmCountdownSeconds: 0,  // 闹钟倒计时秒数
    alarmCountdownText: '',    // 闹钟倒计时显示文本
    alarmCountdownStartTime: 0, // 闹钟倒计时开始时间戳
    alarmHoursArray: [],      // 小时选择器数组（0-12）
    alarmMinutesArray: [],    // 分钟选择器数组（0-59）
    audioContext: null,       // 音频上下文（用于播放铃声）
    previewAudioContext: null, // 试听音频上下文
    isPreviewing: false,      // 是否正在试听
    alarmMusicList: [         // 闹钟音乐列表
      {
        id: 1,
        name: '默认铃声',
        fileId: 'cloud://cloud1-6g9kh7g2ebd540a8.636c-cloud1-6g9kh7g2ebd540a8-1385108388/alarm.mp3'
      }
    ],
    selectedMusicId: 1,       // 当前选择的音乐ID
    
    // 昨夜睡眠数据
    lastNightSleep: null,     // 昨夜睡眠记录
    hasLastNightData: false,  // 是否有昨夜数据
    sleepEfficiency: null,    // 睡眠效率
    
    // CBT-I 建议数据
    suggestedBedtime: '',     // 建议入睡时间
    fixedWakeTime: '07:00',   // 固定起床时间
    todaySuggestion: '',      // 今日建议
    weekAvgDuration: null,    // 周平均睡眠时长
    
    // 主题相关
    theme: 'light',           // 当前主题
    themeMode: 'system',      // 主题模式
    showThemeSelector: false  // 是否显示主题选择器
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    // 初始化主题
    this.initTheme()
    // 加载设置
    this.loadSettings()
    // 预加载默认音乐
    this.preloadDefaultMusic()
    // 检查是否有未完成的睡眠记录
    this.checkUnfinishedSleep()
    // 加载最近记录
    this.loadRecentRecords()
    // 加载昨夜睡眠数据
    this.loadLastNightSleep()
    // 加载CBT-I建议
    this.loadCBTISuggestion()
    // 启动闹钟倒计时（如果已启用且正在睡眠）
    // 不再自动启动，只在开始睡眠时启动
  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    // 更新主题状态
    const app = getApp()
    this.setData({ 
      theme: app.getTheme(),
      themeMode: app.getThemeMode()
    })
    
    // 如果正在睡眠，继续计时
    if (this.data.isSleeping) {
      this.startTimer()
    } else if (this.data.isWaiting) {
      // 如果正在等待，继续倒计时
      this.startCountdown()
    } else {
      // 重新加载最近记录
      this.loadRecentRecords()
      // 刷新昨夜睡眠数据
      this.loadLastNightSleep()
      // 刷新CBT-I建议
      this.loadCBTISuggestion()
    }
    // 检查闹钟倒计时（仅在正在睡眠时）
    if (this.data.isSleeping && this.data.alarmEnabled) {
      const totalMinutes = this.data.alarmHours * 60 + this.data.alarmMinutes
      if (totalMinutes === 0) {
        // 如果倒计时为0小时0分钟，立即触发闹钟
        setTimeout(() => {
          this.triggerAlarm()
        }, 500)
      } else {
        // 否则启动倒计时
        this.startAlarmCountdown()
      }
    }
  },

  /**
   * 生命周期函数--监听页面隐藏
   */
  onHide() {
    // 页面隐藏时停止计时器（但保持状态）
    if (this.data.timer) {
      clearInterval(this.data.timer)
      this.setData({ timer: null })
    }
    if (this.data.countdownTimer) {
      clearInterval(this.data.countdownTimer)
      this.setData({ countdownTimer: null })
    }
    // 停止闹钟倒计时定时器（但保存状态）
    if (this.data.alarmCountdownTimer) {
      clearInterval(this.data.alarmCountdownTimer)
      this.setData({ alarmCountdownTimer: null })
      // 保存倒计时状态
      if (this.data.alarmCountdownStartTime > 0) {
        wx.setStorageSync('alarmCountdownStartTime', this.data.alarmCountdownStartTime)
      }
    }
    // 停止试听（页面隐藏时）
    this.stopPreview()
  },

  /**
   * 加载设置
   */
  loadSettings() {
    try {
      const delayMinutes = wx.getStorageSync('delayMinutes') || 10
      const alarmHours = wx.getStorageSync('alarmHours')
      const alarmMinutes = wx.getStorageSync('alarmMinutes')
      const alarmEnabled = wx.getStorageSync('alarmEnabled') || false
      const alarmVibrate = wx.getStorageSync('alarmVibrate') !== false // 默认true
      const alarmSound = wx.getStorageSync('alarmSound') !== false // 默认true
      const selectedMusicId = wx.getStorageSync('selectedMusicId') || 1
      
      // 初始化选择器数组
      const hoursArray = []
      const minutesArray = []
      for (let i = 0; i <= 12; i++) {
        hoursArray.push(i)
      }
      for (let i = 0; i <= 59; i++) {
        minutesArray.push(i)
      }
      
      this.setData({
        delayMinutes,
        alarmHours: alarmHours !== undefined ? alarmHours : 0,
        alarmMinutes: alarmMinutes !== undefined ? alarmMinutes : 30,
        alarmEnabled,
        alarmVibrate,
        alarmSound,
        selectedMusicId,
        alarmHoursArray: hoursArray,
        alarmMinutesArray: minutesArray
      })
      
      // 如果闹钟已启用，启动倒计时
      if (alarmEnabled && (alarmHours > 0 || alarmMinutes > 0)) {
        // 不再自动启动，只在开始睡眠时启动
        // this.startAlarmCountdown()
      }
    } catch (error) {
      console.error('加载设置失败：', error)
    }
  },

  /**
   * 调整延迟时间
   */
  adjustDelay(e) {
    const action = e.currentTarget.dataset.action
    let delayMinutes = this.data.delayMinutes
    
    if (action === 'plus') {
      delayMinutes = Math.min(delayMinutes + 1, 60)
    } else if (action === 'minus') {
      delayMinutes = Math.max(delayMinutes - 1, 0)
    }
    
    this.setData({ delayMinutes })
    wx.setStorageSync('delayMinutes', delayMinutes)
  },

  /**
   * 输入延迟时间
   */
  onDelayInput(e) {
    let value = parseInt(e.detail.value)
    if (isNaN(value)) {
      value = 0
    }
    value = Math.max(0, Math.min(60, value))
    this.setData({ delayMinutes: value })
    wx.setStorageSync('delayMinutes', value)
  },

  /**
   * 切换睡眠状态
   */
  toggleSleep() {
    if (this.data.isSleeping) {
      // 停止睡眠，保存记录
      this.stopSleep()
    } else if (this.data.isWaiting) {
      // 取消等待
      this.cancelWaiting()
    } else {
      // 开始等待倒计时
      this.startWaiting()
    }
  },

  /**
   * 开始等待倒计时
   */
  startWaiting() {
    const delaySeconds = this.data.delayMinutes * 60
    
    // 如果延迟为0，直接开始睡眠
    if (delaySeconds === 0) {
      wx.showToast({
        title: '立即开始计时',
        icon: 'success',
        duration: 1500
      })
      this.startSleep()
      return
    }
    
    this.setData({
      isWaiting: true,
      countdownSeconds: delaySeconds,
      sleepStartTime: this.formatTime(new Date())
    })
    
    // 保存状态
    wx.setStorageSync('isWaiting', true)
    wx.setStorageSync('waitingStartTime', Date.now())
    wx.setStorageSync('delaySeconds', delaySeconds)
    
    // 开始倒计时
    this.startCountdown()
    
    wx.showToast({
      title: `${this.data.delayMinutes}分钟后开始计时`,
      icon: 'none',
      duration: 2000
    })
  },

  /**
   * 开始倒计时
   */
  startCountdown() {
    if (this.data.countdownTimer) {
      clearInterval(this.data.countdownTimer)
    }
    
    const timer = setInterval(() => {
      let countdownSeconds = this.data.countdownSeconds - 1
      
      if (countdownSeconds <= 0) {
        // 倒计时结束，开始睡眠
        clearInterval(timer)
        this.setData({ 
          countdownTimer: null,
          isWaiting: false,
          countdownSeconds: 0
        })
        wx.removeStorageSync('isWaiting')
        this.startSleep()
      } else {
        // 更新倒计时显示
        const minutes = Math.floor(countdownSeconds / 60)
        const seconds = countdownSeconds % 60
        const countdownText = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
        
        this.setData({
          countdownSeconds,
          countdownText
        })
      }
    }, 1000)
    
    this.setData({ countdownTimer: timer })
    
    // 立即更新一次显示
    const minutes = Math.floor(this.data.countdownSeconds / 60)
    const seconds = this.data.countdownSeconds % 60
    const countdownText = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    this.setData({ countdownText })
  },

  /**
   * 取消等待
   */
  cancelWaiting() {
    if (this.data.countdownTimer) {
      clearInterval(this.data.countdownTimer)
      this.setData({ countdownTimer: null })
    }
    
    // 停止闹钟倒计时（如果正在运行）
    if (this.data.alarmCountdownTimer) {
      this.stopAlarmCountdown()
    }
    
    this.setData({
      isWaiting: false,
      countdownSeconds: 0,
      countdownText: ''
    })
    
    wx.removeStorageSync('isWaiting')
    wx.removeStorageSync('waitingStartTime')
    wx.removeStorageSync('delaySeconds')
  },

  /**
   * 开始睡眠
   */
  startSleep() {
    const now = new Date()
    const timeStr = this.formatTime(now)
    const timestamp = now.getTime()

    this.setData({
      isSleeping: true,
      isWaiting: false,
      sleepStartTime: timeStr,
      sleepStartTimestamp: timestamp,
      sleepDuration: '00:00:00'
    })

    // 保存开始时间到本地存储
    wx.setStorageSync('sleepStartTime', timestamp)
    wx.setStorageSync('sleepStartTimeStr', timeStr)
    wx.removeStorageSync('isWaiting')

    // 开始计时
    this.startTimer()
    
    // 如果启用了闹钟，检查倒计时设置
    if (this.data.alarmEnabled) {
      const totalMinutes = this.data.alarmHours * 60 + this.data.alarmMinutes
      if (totalMinutes === 0) {
        // 如果倒计时为0小时0分钟，立即触发闹钟
        setTimeout(() => {
          this.triggerAlarm()
        }, 500) // 延迟500ms确保状态已更新
      } else {
        // 否则启动倒计时
        this.startAlarmCountdown()
      }
    }

    wx.showToast({
      title: '开始记录睡眠',
      icon: 'success'
    })
  },

  /**
   * 停止睡眠并保存记录
   */
  async stopSleep() {
    // 立即停止计时器
    if (this.data.timer) {
      clearInterval(this.data.timer)
      this.setData({ timer: null })
    }

    const { sleepStartTimestamp, sleepStartTime } = this.data
    const now = new Date()
    const sleepEndTime = this.formatTime(now)
    const sleepEndTimestamp = now.getTime()

    // 计算睡眠时长（小时）
    const durationMs = sleepEndTimestamp - sleepStartTimestamp
    const durationHours = parseFloat((durationMs / (1000 * 60 * 60)).toFixed(1))

    // 先清空睡眠状态（立即停止计时）
    this.setData({
      isSleeping: false,
      sleepStartTime: '',
      sleepStartTimestamp: 0,
      sleepDuration: '00:00:00'
    })

    // 清除本地存储
    wx.removeStorageSync('sleepStartTime')
    wx.removeStorageSync('sleepStartTimeStr')

    // 显示确认对话框
    wx.showModal({
      title: '睡眠结束',
      content: `本次睡眠时长：${durationHours} 小时\n是否计入总睡眠时长？`,
      confirmText: '计入',
      cancelText: '不计入',
      success: async (res) => {
        if (res.confirm) {
          // 确定：计入总睡眠时长
          await this.saveSleepRecord(sleepStartTime, sleepEndTime, durationHours, now)
        } else {
          // 取消：不计入总睡眠时长
          wx.showToast({
            title: '已取消记录',
            icon: 'none'
          })
        }
        // 重新加载最近记录
        this.loadRecentRecords()
      }
    })
    
    // 停止闹钟倒计时
    if (this.data.alarmCountdownTimer) {
      this.stopAlarmCountdown()
    }
  },

  /**
   * 保存睡眠记录（支持累加）
   */
  async saveSleepRecord(sleepStartTime, sleepEndTime, durationHours, now) {
    wx.showLoading({
      title: '保存中...'
    })

    try {
      // 获取今天的日期
      const today = this.formatDate(now)

      // 查询今天是否已有记录
      const todayRecords = await db.collection('sleep_records')
        .where({
          date: today
        })
        .get()

      if (todayRecords.data.length > 0) {
        // 如果今天已有记录，合并睡眠时间范围
        const earliestStart = todayRecords.data.reduce((earliest, record) => {
          return record.sleepStart < earliest ? record.sleepStart : earliest
        }, sleepStartTime)
        const latestEnd = todayRecords.data.reduce((latest, record) => {
          return record.sleepEnd > latest ? record.sleepEnd : latest
        }, sleepEndTime)

        // 根据合并后的时间范围重新计算duration（而不是累加duration）
        const mergedDuration = this.calculateDurationFromTimes(earliestStart, latestEnd)

        // 更新第一条记录（合并所有记录）
        await db.collection('sleep_records').doc(todayRecords.data[0]._id).update({
          data: {
            sleepStart: earliestStart,
            sleepEnd: latestEnd,
            duration: mergedDuration
          }
        })

        // 删除其他记录（已合并）
        for (let i = 1; i < todayRecords.data.length; i++) {
          await db.collection('sleep_records').doc(todayRecords.data[i]._id).remove()
        }

        wx.hideLoading()
        wx.showToast({
          title: '已累加到今日记录',
          icon: 'success'
        })
      } else {
        // 如果今天没有记录，新增一条
        await db.collection('sleep_records').add({
          data: {
            date: today,
            sleepStart: sleepStartTime,
            sleepEnd: sleepEndTime,
            duration: durationHours,
            remark: '',
            createTime: new Date()
          }
        })

        wx.hideLoading()
        wx.showToast({
          title: '记录已保存',
          icon: 'success'
        })
      }

    } catch (error) {
      console.error('保存失败：', error)
      wx.hideLoading()
      wx.showToast({
        title: '保存失败，请重试',
        icon: 'none'
      })
    }
  },

  /**
   * 取消睡眠记录
   */
  cancelSleep() {
    if (this.data.timer) {
      clearInterval(this.data.timer)
      this.setData({ timer: null })
    }

    // 停止闹钟倒计时
    if (this.data.alarmCountdownTimer) {
      this.stopAlarmCountdown()
    }

    this.setData({
      isSleeping: false,
      sleepStartTime: '',
      sleepStartTimestamp: 0,
      sleepDuration: '00:00:00'
    })

    wx.removeStorageSync('sleepStartTime')
    wx.removeStorageSync('sleepStartTimeStr')
  },

  /**
   * 开始计时器（精确到秒）
   */
  startTimer() {
    if (this.data.timer) {
      clearInterval(this.data.timer)
    }

    const timer = setInterval(() => {
      const { sleepStartTimestamp } = this.data
      if (!sleepStartTimestamp) return

      const now = new Date().getTime()
      const durationMs = now - sleepStartTimestamp
      const hours = Math.floor(durationMs / (1000 * 60 * 60))
      const minutes = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60))
      const seconds = Math.floor((durationMs % (1000 * 60)) / 1000)
      
      const durationStr = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      
      this.setData({
        sleepDuration: durationStr
      })
    }, 1000)

    this.setData({ timer })
  },

  /**
   * 检查是否有未完成的睡眠记录
   */
  checkUnfinishedSleep() {
    try {
      const isWaiting = wx.getStorageSync('isWaiting')
      const waitingStartTime = wx.getStorageSync('waitingStartTime')
      const delaySeconds = wx.getStorageSync('delaySeconds')
      
      if (isWaiting && waitingStartTime && delaySeconds) {
        // 恢复等待状态
        const elapsed = Math.floor((Date.now() - waitingStartTime) / 1000)
        const remaining = Math.max(0, delaySeconds - elapsed)
        
        if (remaining > 0) {
          this.setData({
            isWaiting: true,
            countdownSeconds: remaining,
            sleepStartTime: this.formatTime(new Date(waitingStartTime))
          })
          this.startCountdown()
        } else {
          // 等待时间已过，直接开始睡眠
          wx.removeStorageSync('isWaiting')
          this.startSleep()
        }
        return
      }
      
      const sleepStartTime = wx.getStorageSync('sleepStartTime')
      const sleepStartTimeStr = wx.getStorageSync('sleepStartTimeStr')
      
      if (sleepStartTime && sleepStartTimeStr) {
        // 恢复睡眠状态
        this.setData({
          isSleeping: true,
          sleepStartTime: sleepStartTimeStr,
          sleepStartTimestamp: sleepStartTime
        })
        this.startTimer()
        
        // 如果启用了闹钟，检查倒计时设置
        if (this.data.alarmEnabled) {
          const totalMinutes = this.data.alarmHours * 60 + this.data.alarmMinutes
          if (totalMinutes === 0) {
            // 如果倒计时为0小时0分钟，立即触发闹钟
            setTimeout(() => {
              this.triggerAlarm()
            }, 500)
          } else {
            // 否则恢复闹钟倒计时
            this.startAlarmCountdown()
          }
        }
      }
    } catch (error) {
      console.error('检查睡眠状态失败：', error)
    }
  },

  /**
   * 加载最近记录
   */
  async loadRecentRecords() {
    try {
      const result = await db.collection('sleep_records')
        .orderBy('createTime', 'desc')
        .limit(5)
        .get()

      this.setData({
        recentRecords: result.data || []
      })
    } catch (error) {
      console.error('加载记录失败：', error)
    }
  },

  /**
   * 加载昨夜睡眠数据
   */
  async loadLastNightSleep() {
    try {
      // 获取昨天的日期
      const today = new Date()
      const yesterday = new Date(today)
      yesterday.setDate(today.getDate() - 1)
      const yesterdayStr = this.formatDate(yesterday)
      
      // 查询昨夜的睡眠记录
      const result = await db.collection('sleep_records')
        .where({
          date: yesterdayStr
        })
        .get()
      
      if (result.data && result.data.length > 0) {
        const record = result.data[0]
        
        // 计算睡眠效率
        const sleepMinutes = (record.duration || 0) * 60
        const fallAsleepDelay = record.fallAsleepDelay || 10
        const wakeMinutes = record.wakeMinutes || 0
        const bedMinutes = sleepMinutes + fallAsleepDelay + wakeMinutes
        const sleepEfficiency = bedMinutes > 0 ? Math.round((sleepMinutes / bedMinutes) * 100) : null
        
        this.setData({
          lastNightSleep: record,
          hasLastNightData: true,
          sleepEfficiency: sleepEfficiency
        })
      } else {
        this.setData({
          lastNightSleep: null,
          hasLastNightData: false,
          sleepEfficiency: null
        })
      }
    } catch (error) {
      console.error('加载昨夜睡眠数据失败：', error)
      this.setData({
        lastNightSleep: null,
        hasLastNightData: false
      })
    }
  },

  /**
   * 加载CBT-I建议
   */
  async loadCBTISuggestion() {
    try {
      // 加载用户设置的固定起床时间
      const fixedWakeTime = wx.getStorageSync('cbti_fixedWakeTime') || '07:00'
      const targetSleepHours = wx.getStorageSync('cbti_targetSleepHours') || 7
      const suggestedBedDuration = wx.getStorageSync('cbti_bedDuration') || targetSleepHours
      
      // 计算建议入睡时间
      const [wakeHour, wakeMinute] = fixedWakeTime.split(':').map(Number)
      let bedHour = wakeHour - Math.floor(suggestedBedDuration)
      let bedMinute = wakeMinute - Math.round((suggestedBedDuration % 1) * 60)
      
      if (bedMinute < 0) {
        bedMinute += 60
        bedHour -= 1
      }
      if (bedHour < 0) {
        bedHour += 24
      }
      
      const suggestedBedtime = `${String(bedHour).padStart(2, '0')}:${String(bedMinute).padStart(2, '0')}`
      
      // 获取最近7天的平均睡眠时长
      const today = new Date()
      const sevenDaysAgo = new Date(today)
      sevenDaysAgo.setDate(today.getDate() - 6)
      
      const result = await db.collection('sleep_records')
        .where({
          date: db.command.gte(this.formatDate(sevenDaysAgo))
        })
        .get()
      
      let weekAvgDuration = null
      let todaySuggestion = ''
      
      if (result.data && result.data.length > 0) {
        const totalDuration = result.data.reduce((sum, r) => sum + (r.duration || 0), 0)
        weekAvgDuration = (totalDuration / result.data.length).toFixed(1)
        
        // 生成今日建议
        if (parseFloat(weekAvgDuration) < 6) {
          todaySuggestion = '您的睡眠时间偏少，今晚建议早点休息'
        } else if (parseFloat(weekAvgDuration) > 9) {
          todaySuggestion = '您的睡眠时间较长，注意保持活力'
        } else {
          todaySuggestion = '您的睡眠状况良好，继续保持规律作息'
        }
      } else {
        todaySuggestion = '开始记录睡眠，获取个性化建议'
      }
      
      this.setData({
        fixedWakeTime,
        suggestedBedtime,
        weekAvgDuration,
        todaySuggestion
      })
    } catch (error) {
      console.error('加载CBT-I建议失败：', error)
    }
  },

  /**
   * 确认昨夜睡眠记录
   */
  confirmLastNightSleep() {
    const record = this.data.lastNightSleep
    if (!record) return
    
    // 跳转到编辑页面
    wx.navigateTo({
      url: `/pages/addRecord/addRecord?id=${record._id}`
    })
  },

  /**
   * 跳转到CBT-I页面
   */
  goToCBTI() {
    wx.switchTab({
      url: '/pages/cbti/cbti'
    })
  },

  /**
   * 跳转到环境检测页面
   */
  goToEnvCheck() {
    wx.navigateTo({
      url: '/pages/envCheck/envCheck'
    })
  },

  /**
   * 闹钟小时选择
   */
  onAlarmHoursChange(e) {
    const hours = parseInt(e.detail.value) || 0
    this.setData({ alarmHours: hours })
    wx.setStorageSync('alarmHours', hours)
    
    // 如果正在睡眠且闹钟已启用，重新启动倒计时
    if (this.data.isSleeping && this.data.alarmEnabled) {
      const totalMinutes = hours * 60 + this.data.alarmMinutes
      if (totalMinutes === 0) {
        // 如果倒计时为0小时0分钟，立即触发闹钟
        this.stopAlarmCountdown()
        setTimeout(() => {
          this.triggerAlarm()
        }, 500)
      } else {
        // 否则重新启动倒计时
        this.startAlarmCountdown()
      }
    }
  },

  /**
   * 闹钟分钟选择
   */
  onAlarmMinutesChange(e) {
    const minutes = parseInt(e.detail.value) || 0
    this.setData({ alarmMinutes: minutes })
    wx.setStorageSync('alarmMinutes', minutes)
    
    // 如果正在睡眠且闹钟已启用，重新启动倒计时
    if (this.data.isSleeping && this.data.alarmEnabled) {
      const totalMinutes = this.data.alarmHours * 60 + minutes
      if (totalMinutes === 0) {
        // 如果倒计时为0小时0分钟，立即触发闹钟
        this.stopAlarmCountdown()
        setTimeout(() => {
          this.triggerAlarm()
        }, 500)
      } else {
        // 否则重新启动倒计时
        this.startAlarmCountdown()
      }
    }
  },

  /**
   * 闹钟开关
   */
  onAlarmSwitchChange(e) {
    const enabled = e.detail.value
    this.setData({ alarmEnabled: enabled })
    wx.setStorageSync('alarmEnabled', enabled)
    
    if (enabled) {
      // 启用闹钟，但不立即启动倒计时
      // 只有在开始睡眠时才会启动倒计时
      // 如果当前正在睡眠，检查倒计时设置
      if (this.data.isSleeping) {
        const totalMinutes = this.data.alarmHours * 60 + this.data.alarmMinutes
        if (totalMinutes === 0) {
          // 如果倒计时为0小时0分钟，立即触发闹钟
          setTimeout(() => {
            this.triggerAlarm()
          }, 500)
        } else {
          // 否则启动倒计时
          this.startAlarmCountdown()
        }
      }
    } else {
      // 关闭闹钟，清除定时器
      this.stopAlarmCountdown()
    }
  },

  /**
   * 震动开关
   */
  onVibrateSwitchChange(e) {
    const vibrate = e.detail.value
    this.setData({ alarmVibrate: vibrate })
    wx.setStorageSync('alarmVibrate', vibrate)
  },

  /**
   * 铃声开关
   */
  onSoundSwitchChange(e) {
    const sound = e.detail.value
    this.setData({ alarmSound: sound })
    wx.setStorageSync('alarmSound', sound)
  },

  /**
   * 启动闹钟倒计时
   */
  startAlarmCountdown() {
    const totalMinutes = this.data.alarmHours * 60 + this.data.alarmMinutes
    if (!this.data.alarmEnabled || totalMinutes <= 0) {
      return
    }

    // 停止旧的倒计时
    this.stopAlarmCountdown()

    // 检查是否有未完成的倒计时（从本地存储恢复）
    const savedStartTime = wx.getStorageSync('alarmCountdownStartTime')
    const savedHours = wx.getStorageSync('alarmHours')
    const savedMinutes = wx.getStorageSync('alarmMinutes')
    
    let countdownSeconds = 0
    let startTime = Date.now()
    
    if (savedStartTime && savedHours === this.data.alarmHours && savedMinutes === this.data.alarmMinutes) {
      // 有保存的倒计时，计算剩余时间
      const elapsed = Math.floor((Date.now() - savedStartTime) / 1000)
      const totalSeconds = (savedHours * 60 + savedMinutes) * 60
      countdownSeconds = Math.max(0, totalSeconds - elapsed)
      
      if (countdownSeconds <= 0) {
        // 倒计时已结束，触发闹钟
        this.triggerAlarm()
        return
      }
    } else {
      // 没有保存的倒计时，重新开始
      countdownSeconds = totalMinutes * 60
      startTime = Date.now()
    }
    
    this.setData({
      alarmCountdownSeconds: countdownSeconds,
      alarmCountdownStartTime: startTime
    })

    // 保存倒计时开始时间
    wx.setStorageSync('alarmCountdownStartTime', startTime)

    // 启动倒计时定时器
    const timer = setInterval(() => {
      let seconds = this.data.alarmCountdownSeconds - 1
      
      if (seconds <= 0) {
        // 倒计时归零，触发闹钟
        clearInterval(timer)
        this.setData({ 
          alarmCountdownTimer: null,
          alarmCountdownSeconds: 0,
          alarmCountdownText: '00:00'
        })
        wx.removeStorageSync('alarmCountdownStartTime')
        this.triggerAlarm()
      } else {
        // 更新倒计时显示
        const hours = Math.floor(seconds / 3600)
        const minutes = Math.floor((seconds % 3600) / 60)
        const secs = seconds % 60
        let countdownText = ''
        if (hours > 0) {
          countdownText = `${hours}小时${String(minutes).padStart(2, '0')}分${String(secs).padStart(2, '0')}秒`
        } else {
          countdownText = `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        }
        
        this.setData({
          alarmCountdownSeconds: seconds,
          alarmCountdownText: countdownText
        })
      }
    }, 1000)

    this.setData({ alarmCountdownTimer: timer })
    
    // 立即更新一次显示
    const hours = Math.floor(countdownSeconds / 3600)
    const minutes = Math.floor((countdownSeconds % 3600) / 60)
    const secs = countdownSeconds % 60
    let countdownText = ''
    if (hours > 0) {
      countdownText = `${hours}小时${String(minutes).padStart(2, '0')}分${String(secs).padStart(2, '0')}秒`
    } else {
      countdownText = `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    }
    this.setData({ alarmCountdownText: countdownText })
  },

  /**
   * 停止闹钟倒计时
   */
  stopAlarmCountdown() {
    if (this.data.alarmCountdownTimer) {
      clearInterval(this.data.alarmCountdownTimer)
      this.setData({ alarmCountdownTimer: null })
    }
    this.setData({
      alarmCountdownSeconds: 0,
      alarmCountdownText: '',
      alarmCountdownStartTime: 0
    })
    wx.removeStorageSync('alarmCountdownStartTime')
  },

  /**
   * 触发闹钟
   */
  triggerAlarm() {
    const { alarmVibrate, alarmSound } = this.data
    
    wx.showModal({
      title: '⏰ 睡眠闹钟',
      content: '该起床了！',
      showCancel: false,
      confirmText: '知道了',
      success: () => {
        // 停止音频播放
        if (this.data.audioContext) {
          this.data.audioContext.stop()
          this.data.audioContext.destroy()
          this.setData({ audioContext: null })
        }
        // 重新检查闹钟（如果明天还要响）
        if (this.data.alarmEnabled && this.data.alarmTime) {
          this.checkAlarm()
        }
      }
    })
    
    // 震动
    if (alarmVibrate) {
      wx.vibrateShort({
        type: 'heavy'
      })
      // 连续震动3次
      setTimeout(() => {
        wx.vibrateShort({ type: 'heavy' })
      }, 500)
      setTimeout(() => {
        wx.vibrateShort({ type: 'heavy' })
      }, 1000)
    }
    
    // 铃声播放
    if (alarmSound) {
      this.playAlarmSound()
    }
  },

  /**
   * 预加载默认音乐
   */
  preloadDefaultMusic() {
    try {
      const music = this.getCurrentMusic()
      if (!music || !music.fileId) {
        return
      }

      // 创建预加载音频上下文（但不播放）
      const preloadContext = wx.createInnerAudioContext()
      preloadContext.src = music.fileId
      preloadContext.volume = 0 // 静音预加载
      
      // 预加载完成后保存上下文（但不播放）
      preloadContext.onCanplay(() => {
        console.log('音乐预加载完成')
        // 不播放，只预加载
        preloadContext.destroy()
      })
      
      preloadContext.onError((res) => {
        console.error('音乐预加载失败：', res)
        preloadContext.destroy()
      })
      
      // 开始预加载（但不播放）
      // 注意：微信小程序可能不支持预加载，这里尝试调用play然后立即停止
      preloadContext.play()
      setTimeout(() => {
        preloadContext.stop()
        preloadContext.destroy()
      }, 100)
      
    } catch (error) {
      console.error('预加载音乐失败：', error)
    }
  },

  /**
   * 播放闹钟铃声
   */
  playAlarmSound() {
    try {
      const music = this.getCurrentMusic()
      if (!music || !music.fileId) {
        // 如果没有音乐文件，使用震动模拟
        wx.vibrateShort({ type: 'medium' })
        setTimeout(() => {
          wx.vibrateShort({ type: 'medium' })
        }, 300)
        setTimeout(() => {
          wx.vibrateShort({ type: 'medium' })
        }, 600)
        return
      }

      // 停止之前的音频
      if (this.data.audioContext) {
        this.data.audioContext.stop()
        this.data.audioContext.destroy()
      }

      // 创建新的音频上下文
      const audioContext = wx.createInnerAudioContext()
      audioContext.src = music.fileId
      audioContext.loop = true // 循环播放直到用户关闭
      audioContext.obeyMuteSwitch = false // 忽略系统静音开关
      audioContext.volume = 1.0 // 最大音量
      
      audioContext.onPlay(() => {
        console.log('闹钟铃声开始播放')
      })
      
      audioContext.onError((res) => {
        console.error('音频播放失败：', res)
        // 播放失败时使用震动作为备选方案
        wx.vibrateShort({ type: 'heavy' })
      })
      
      audioContext.play()
      this.setData({ audioContext })
      
    } catch (error) {
      console.error('播放铃声失败：', error)
      // 失败时使用震动作为备选方案
      wx.vibrateShort({ type: 'heavy' })
    }
  },

  /**
   * 试听铃声（根据震动开关同步震动）
   */
  previewAlarmSound() {
    try {
      // 如果正在试听，则停止
      if (this.data.isPreviewing && this.data.previewAudioContext) {
        this.stopPreview()
        return
      }

      const music = this.getCurrentMusic()
      if (!music || !music.fileId) {
        wx.showToast({
          title: '暂无音乐文件',
          icon: 'none'
        })
        return
      }

      // 先停止之前的音频（如果有）
      if (this.data.previewAudioContext) {
        this.data.previewAudioContext.stop()
        this.data.previewAudioContext.destroy()
      }

      // 创建试听音频上下文
      const previewAudioContext = wx.createInnerAudioContext()
      previewAudioContext.src = music.fileId
      previewAudioContext.loop = false // 试听不循环
      previewAudioContext.obeyMuteSwitch = false // 忽略静音开关
      previewAudioContext.volume = 1.0 // 最大音量
      
      // 先设置音频上下文，避免状态不同步
      this.setData({ previewAudioContext })
      
      previewAudioContext.onPlay(() => {
        console.log('试听开始播放')
        this.setData({ isPreviewing: true })
        
        // 如果启用震动，同步震动
        if (this.data.alarmVibrate) {
          wx.vibrateShort({ type: 'medium' })
        }
      })
      
      previewAudioContext.onEnded(() => {
        // 播放结束
        console.log('试听播放结束')
        this.stopPreview()
      })
      
      previewAudioContext.onStop(() => {
        // 手动停止
        console.log('试听已停止')
        this.setData({ isPreviewing: false })
      })
      
      previewAudioContext.onError((res) => {
        console.error('试听失败：', res)
        wx.showToast({
          title: '播放失败',
          icon: 'none'
        })
        this.stopPreview()
      })
      
      // 播放音频
      previewAudioContext.play()
      
    } catch (error) {
      console.error('试听失败：', error)
      wx.showToast({
        title: '试听失败',
        icon: 'none'
      })
      this.stopPreview()
    }
  },

  /**
   * 停止试听
   */
  stopPreview() {
    console.log('停止试听，当前状态：', this.data.isPreviewing, !!this.data.previewAudioContext)
    
    if (this.data.previewAudioContext) {
      try {
        this.data.previewAudioContext.stop()
        this.data.previewAudioContext.destroy()
      } catch (error) {
        console.error('停止音频失败：', error)
      }
    }
    
    // 确保状态更新
    this.setData({
      previewAudioContext: null,
      isPreviewing: false
    })
  },

  /**
   * 获取当前选择的音乐
   */
  getCurrentMusic() {
    const { alarmMusicList, selectedMusicId } = this.data
    return alarmMusicList.find(music => music.id === selectedMusicId) || alarmMusicList[0]
  },

  /**
   * 选择音乐
   */
  selectMusic(e) {
    const musicId = e.currentTarget.dataset.id
    if (musicId === this.data.selectedMusicId) {
      return
    }
    
    // 停止当前试听
    this.stopPreview()
    
    this.setData({ selectedMusicId: musicId })
    wx.setStorageSync('selectedMusicId', musicId)
    
    wx.showToast({
      title: '已切换音乐',
      icon: 'success'
    })
  },

  /**
   * 计算睡眠时长（支持跨天）
   * @param {string} sleepStart - 入睡时间 "HH:mm"
   * @param {string} sleepEnd - 起床时间 "HH:mm"
   * @returns {number} 时长（小时）
   */
  calculateDurationFromTimes(sleepStart, sleepEnd) {
    try {
      // 解析时间字符串 "HH:mm"
      const [startHour, startMin] = sleepStart.split(':').map(Number)
      const [endHour, endMin] = sleepEnd.split(':').map(Number)
      
      // 转换为分钟
      let startTotalMin = startHour * 60 + startMin
      let endTotalMin = endHour * 60 + endMin
      
      // 如果结束时间小于开始时间，说明跨天了
      if (endTotalMin < startTotalMin) {
        endTotalMin += 24 * 60  // 加上24小时
      }
      
      // 计算时长（分钟）
      const durationMinutes = endTotalMin - startTotalMin
      
      // 转换为小时，保留一位小数
      return parseFloat((durationMinutes / 60).toFixed(1))
    } catch (error) {
      console.error('计算时长失败：', error)
      return 0
    }
  },

  /**
   * 格式化时间 HH:mm
   */
  formatTime(date) {
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    return `${hours}:${minutes}`
  },

  /**
   * 格式化日期 YYYY-MM-DD
   */
  formatDate(date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  // ========== 主题相关方法 ==========

  /**
   * 初始化主题
   */
  initTheme() {
    const app = getApp()
    this.setData({
      theme: app.getTheme(),
      themeMode: app.getThemeMode()
    })
  },

  /**
   * 主题变化回调
   */
  onThemeChange(theme) {
    this.setData({ theme })
  },

  /**
   * 显示主题选择弹窗
   */
  showThemeModal() {
    this.setData({ showThemeSelector: true })
  },

  /**
   * 隐藏主题选择弹窗
   */
  hideThemeModal() {
    this.setData({ showThemeSelector: false })
  },

  /**
   * 选择主题
   */
  selectTheme(e) {
    const mode = e.currentTarget.dataset.mode
    const app = getApp()
    app.setTheme(mode)
    this.setData({
      themeMode: mode,
      theme: app.getTheme(),
      showThemeSelector: false
    })
    wx.showToast({
      title: mode === 'light' ? '已切换浅色' : (mode === 'dark' ? '已切换深色' : '跟随系统'),
      icon: 'none'
    })
  },

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload() {
    if (this.data.timer) {
      clearInterval(this.data.timer)
    }
    if (this.data.countdownTimer) {
      clearInterval(this.data.countdownTimer)
    }
    if (this.data.alarmCountdownTimer) {
      clearInterval(this.data.alarmCountdownTimer)
    }
    // 停止试听
    this.stopPreview()
    // 停止闹钟音频
    if (this.data.audioContext) {
      this.data.audioContext.stop()
      this.data.audioContext.destroy()
    }
  }
})



