// pages/cbti/cbti.js
const db = wx.cloud.database()

Page({
  data: {
    // 睡眠效率相关
    sleepEfficiency: null,
    seLevel: '',
    avgSleepTime: null,
    avgBedTime: null,
    seTrend: 0,
    seTrendText: '',
    
    // 就寝窗口相关
    fixedWakeTime: '07:00',
    targetSleepHours: 7,
    targetSleepHoursIndex: 2,
    targetHoursArray: ['5', '6', '7', '8', '9'],
    suggestedBedtime: '',
    suggestedBedDuration: null,
    lastAdjustment: '',
    
    // 提醒设置
    bedtimeReminderEnabled: false,
    caffeineReminderEnabled: false,
    screenReminderEnabled: false,
    caffeineStopTime: '14:00',
    
    // 页面状态
    cbtiInfoExpanded: false,
    weeklyRecords: [],
    lastWeekRecords: [],
    
    // 主题
    theme: 'light'
  },

  onLoad() {
    this.loadSettings()
    this.loadSleepData()
  },

  onShow() {
    // 初始化主题
    const app = getApp()
    this.setData({ theme: app.getTheme() })
    this.loadSleepData()
  },

  // 主题变化回调
  onThemeChange(theme) {
    this.setData({ theme })
  },

  /**
   * 加载设置
   */
  loadSettings() {
    const fixedWakeTime = wx.getStorageSync('cbti_fixedWakeTime') || '07:00'
    const targetSleepHours = wx.getStorageSync('cbti_targetSleepHours') || 7
    const bedtimeReminderEnabled = wx.getStorageSync('cbti_bedtimeReminder') || false
    const caffeineReminderEnabled = wx.getStorageSync('cbti_caffeineReminder') || false
    const screenReminderEnabled = wx.getStorageSync('cbti_screenReminder') || false
    const suggestedBedDuration = wx.getStorageSync('cbti_bedDuration') || targetSleepHours
    
    const targetSleepHoursIndex = this.data.targetHoursArray.indexOf(String(targetSleepHours))
    
    this.setData({
      fixedWakeTime,
      targetSleepHours,
      targetSleepHoursIndex: targetSleepHoursIndex >= 0 ? targetSleepHoursIndex : 2,
      bedtimeReminderEnabled,
      caffeineReminderEnabled,
      screenReminderEnabled,
      suggestedBedDuration
    })
    
    this.calculateSuggestedBedtime()
  },

  /**
   * 加载睡眠数据
   */
  async loadSleepData() {
    try {
      const today = new Date()
      const sevenDaysAgo = new Date(today)
      sevenDaysAgo.setDate(today.getDate() - 6)
      const fourteenDaysAgo = new Date(today)
      fourteenDaysAgo.setDate(today.getDate() - 13)
      
      // 获取最近14天的数据
      const result = await db.collection('sleep_records')
        .where({
          date: db.command.gte(this.formatDate(fourteenDaysAgo))
        })
        .orderBy('date', 'desc')
        .get()
      
      const records = result.data || []
      
      // 分割为本周和上周
      const weeklyRecords = records.filter(r => r.date >= this.formatDate(sevenDaysAgo))
      const lastWeekRecords = records.filter(r => r.date < this.formatDate(sevenDaysAgo))
      
      this.setData({ weeklyRecords, lastWeekRecords })
      
      // 计算睡眠效率
      this.calculateSleepEfficiency(weeklyRecords)
      
      // 计算趋势
      this.calculateTrend(weeklyRecords, lastWeekRecords)
      
      // 执行 CBT-I 调整（每周一次）
      this.checkAndAdjustBedtime(weeklyRecords)
      
    } catch (error) {
      console.error('加载睡眠数据失败：', error)
    }
  },

  /**
   * 计算睡眠效率
   */
  calculateSleepEfficiency(records) {
    if (!records || records.length === 0) {
      this.setData({
        sleepEfficiency: null,
        seLevel: '',
        avgSleepTime: null,
        avgBedTime: null
      })
      return
    }
    
    let totalSleepMinutes = 0
    let totalBedMinutes = 0
    let validCount = 0
    
    records.forEach(record => {
      if (record.duration && record.sleepStart && record.sleepEnd) {
        const sleepMinutes = record.duration * 60
        
        // 计算卧床时间（从入睡时间到起床时间 + 入睡延迟）
        const fallAsleepDelay = record.fallAsleepDelay || 10 // 默认10分钟入睡延迟
        const bedMinutes = sleepMinutes + fallAsleepDelay + (record.wakeMinutes || 0)
        
        totalSleepMinutes += sleepMinutes
        totalBedMinutes += bedMinutes
        validCount++
      }
    })
    
    if (validCount === 0 || totalBedMinutes === 0) {
      this.setData({
        sleepEfficiency: null,
        seLevel: '',
        avgSleepTime: null,
        avgBedTime: null
      })
      return
    }
    
    const avgSleepTime = (totalSleepMinutes / validCount / 60).toFixed(1)
    const avgBedTime = (totalBedMinutes / validCount / 60).toFixed(1)
    const sleepEfficiency = Math.round((totalSleepMinutes / totalBedMinutes) * 100)
    
    let seLevel = ''
    if (sleepEfficiency >= 90) {
      seLevel = 'good'
    } else if (sleepEfficiency >= 85) {
      seLevel = ''
    } else if (sleepEfficiency >= 75) {
      seLevel = 'warning'
    } else {
      seLevel = 'bad'
    }
    
    this.setData({
      sleepEfficiency,
      seLevel,
      avgSleepTime,
      avgBedTime
    })
  },

  /**
   * 计算趋势
   */
  calculateTrend(weeklyRecords, lastWeekRecords) {
    if (weeklyRecords.length < 3 || lastWeekRecords.length < 3) {
      this.setData({
        seTrend: 0,
        seTrendText: '数据不足，继续记录'
      })
      return
    }
    
    // 计算本周和上周的平均睡眠效率
    const calcAvgSE = (records) => {
      let totalSleep = 0, totalBed = 0
      records.forEach(r => {
        if (r.duration) {
          totalSleep += r.duration * 60
          totalBed += (r.duration * 60) + (r.fallAsleepDelay || 10)
        }
      })
      return totalBed > 0 ? (totalSleep / totalBed) * 100 : 0
    }
    
    const thisWeekSE = calcAvgSE(weeklyRecords)
    const lastWeekSE = calcAvgSE(lastWeekRecords)
    const diff = thisWeekSE - lastWeekSE
    
    let trendText = ''
    if (diff > 5) {
      trendText = `睡眠效率提升 ${diff.toFixed(0)}%，继续保持！`
    } else if (diff < -5) {
      trendText = `睡眠效率下降 ${Math.abs(diff).toFixed(0)}%，注意调整`
    } else {
      trendText = '睡眠效率保持稳定'
    }
    
    this.setData({
      seTrend: diff,
      seTrendText: trendText
    })
  },

  /**
   * 检查并调整就寝时间（CBT-I 核心逻辑）
   */
  checkAndAdjustBedtime(records) {
    const lastAdjustDate = wx.getStorageSync('cbti_lastAdjustDate')
    const today = this.formatDate(new Date())
    
    // 每7天调整一次
    if (lastAdjustDate) {
      const daysSinceAdjust = this.daysBetween(lastAdjustDate, today)
      if (daysSinceAdjust < 7) {
        return
      }
    }
    
    if (records.length < 5) {
      this.setData({
        lastAdjustment: '需要至少5天数据才能进行调整'
      })
      return
    }
    
    const se = this.data.sleepEfficiency
    if (!se) return
    
    let currentDuration = this.data.suggestedBedDuration || this.data.targetSleepHours
    let adjustment = ''
    
    if (se >= 90) {
      // 睡眠效率很好，增加卧床时间
      currentDuration = Math.min(currentDuration + 0.25, 9)
      adjustment = '睡眠效率 ≥90%，卧床时间 +15分钟'
    } else if (se < 85) {
      // 睡眠效率不足，减少卧床时间
      currentDuration = Math.max(currentDuration - 0.25, 5)
      adjustment = '睡眠效率 <85%，卧床时间 -15分钟'
    } else {
      adjustment = '睡眠效率在目标范围内，保持当前设置'
    }
    
    this.setData({
      suggestedBedDuration: currentDuration,
      lastAdjustment: adjustment
    })
    
    wx.setStorageSync('cbti_bedDuration', currentDuration)
    wx.setStorageSync('cbti_lastAdjustDate', today)
    
    this.calculateSuggestedBedtime()
  },

  /**
   * 计算建议就寝时间
   */
  calculateSuggestedBedtime() {
    const { fixedWakeTime, suggestedBedDuration, targetSleepHours } = this.data
    const duration = suggestedBedDuration || targetSleepHours
    
    // 解析起床时间
    const [wakeHour, wakeMinute] = fixedWakeTime.split(':').map(Number)
    
    // 计算入睡时间
    let bedHour = wakeHour - Math.floor(duration)
    let bedMinute = wakeMinute - Math.round((duration % 1) * 60)
    
    if (bedMinute < 0) {
      bedMinute += 60
      bedHour -= 1
    }
    
    if (bedHour < 0) {
      bedHour += 24
    }
    
    const suggestedBedtime = `${String(bedHour).padStart(2, '0')}:${String(bedMinute).padStart(2, '0')}`
    
    this.setData({ suggestedBedtime })
  },

  /**
   * 起床时间变化
   */
  onWakeTimeChange(e) {
    const fixedWakeTime = e.detail.value
    this.setData({ fixedWakeTime })
    wx.setStorageSync('cbti_fixedWakeTime', fixedWakeTime)
    this.calculateSuggestedBedtime()
  },

  /**
   * 目标睡眠时长变化
   */
  onTargetHoursChange(e) {
    const index = e.detail.value
    const targetSleepHours = parseInt(this.data.targetHoursArray[index])
    
    this.setData({
      targetSleepHoursIndex: index,
      targetSleepHours,
      suggestedBedDuration: targetSleepHours
    })
    
    wx.setStorageSync('cbti_targetSleepHours', targetSleepHours)
    wx.setStorageSync('cbti_bedDuration', targetSleepHours)
    this.calculateSuggestedBedtime()
  },

  /**
   * 就寝提醒开关
   */
  onBedtimeReminderChange(e) {
    const enabled = e.detail.value
    this.setData({ bedtimeReminderEnabled: enabled })
    wx.setStorageSync('cbti_bedtimeReminder', enabled)
    
    if (enabled) {
      wx.showToast({
        title: '提醒已开启',
        icon: 'success'
      })
    }
  },

  /**
   * 咖啡因提醒开关
   */
  onCaffeineReminderChange(e) {
    const enabled = e.detail.value
    this.setData({ caffeineReminderEnabled: enabled })
    wx.setStorageSync('cbti_caffeineReminder', enabled)
  },

  /**
   * 屏幕提醒开关
   */
  onScreenReminderChange(e) {
    const enabled = e.detail.value
    this.setData({ screenReminderEnabled: enabled })
    wx.setStorageSync('cbti_screenReminder', enabled)
  },

  /**
   * 开始放松例程
   */
  startRoutine(e) {
    const type = e.currentTarget.dataset.type
    wx.navigateTo({
      url: `/pages/relaxation/relaxation?type=${type}`
    })
  },

  /**
   * 切换 CBT-I 信息展开
   */
  toggleCbtiInfo() {
    this.setData({
      cbtiInfoExpanded: !this.data.cbtiInfoExpanded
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
   * 计算两个日期之间的天数
   */
  daysBetween(date1, date2) {
    const d1 = new Date(date1)
    const d2 = new Date(date2)
    const diffTime = Math.abs(d2 - d1)
    return Math.floor(diffTime / (1000 * 60 * 60 * 24))
  }
})

