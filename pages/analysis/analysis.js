// pages/analysis/analysis.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    chartData: [],           // 图表数据 [{date, dateLabel, duration}]
    averageDuration: null,   // 平均睡眠时长
    suggestion: '',          // 建议文本
    suggestionType: '',      // 建议类型：good/normal/bad
    loading: false,          // 加载状态
    statsLoaded: false,      // 统计数据是否已加载
    earliestSleepTime: '',   // 最早入睡时间
    latestWakeTime: '',      // 最晚起床时间
    qualityLevel: '',        // 睡眠质量等级
    qualityText: '',         // 睡眠质量文本
    maxDuration: 10,         // 图表最大显示值
    
    // 新增高级指标
    sleepEfficiency: null,   // 睡眠效率
    socialJetlag: null,      // 社会时差（分钟）
    sleepDebt: null,         // 睡眠负债（小时）
    bedtimeVariability: null, // 就寝时间变异性（分钟）
    waketimeVariability: null, // 起床时间变异性（分钟）
    weekdayAvg: null,        // 工作日平均
    weekendAvg: null,        // 周末平均
    
    // 时间范围选择
    rangeIndex: 0,
    rangeOptions: ['7天', '14天', '30天'],
    rangeDays: [7, 14, 30],
    
    // 对比数据
    weekdayData: [],
    weekendData: [],
    
    // 主题
    theme: 'light'
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    // 加载数据
    this.loadChartData()
  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    // 初始化主题
    const app = getApp()
    this.setData({ theme: app.getTheme() })
    // 每次显示时刷新数据
    this.loadChartData()
  },

  // 主题变化回调
  onThemeChange(theme) {
    this.setData({ theme })
  },

  /**
   * 时间范围变化
   */
  onRangeChange(e) {
    const index = e.detail.value
    this.setData({ rangeIndex: index })
    this.loadChartData()
  },

  /**
   * 加载睡眠数据
   */
  async loadChartData() {
    this.setData({
      loading: true
    })

    try {
      const days = this.data.rangeDays[this.data.rangeIndex]
      
      // 获取日期范围
      const today = new Date()
      const startDate = new Date(today)
      startDate.setDate(today.getDate() - (days - 1))

      const startDateStr = this.formatDate(startDate)
      const endDateStr = this.formatDate(today)

      // 查询记录
      const result = await db.collection('sleep_records')
        .where({
          date: db.command.gte(startDateStr).and(db.command.lte(endDateStr))
        })
        .orderBy('date', 'desc')
        .get()

      // 处理数据：按日期分组
      const dataMap = new Map()
      
      result.data.forEach(record => {
        const date = record.date
        if (!dataMap.has(date)) {
          dataMap.set(date, {
            date: date,
            durations: [],
            records: []
          })
        }
        dataMap.get(date).durations.push(record.duration)
        dataMap.get(date).records.push(record)
      })

      // 生成图表数据
      const processedData = []
      for (let i = days - 1; i >= 0; i--) {
        const date = new Date(startDate)
        date.setDate(startDate.getDate() + i)
        const dateStr = this.formatDate(date)
        
        if (dataMap.has(dateStr)) {
          const dayData = dataMap.get(dateStr)
          const avgDuration = dayData.durations.reduce((a, b) => a + b, 0) / dayData.durations.length
          processedData.push({
            date: dateStr,
            dateLabel: this.formatDateLabel(date),
            duration: parseFloat(avgDuration.toFixed(1))
          })
        } else {
          processedData.push({
            date: dateStr,
            dateLabel: this.formatDateLabel(date),
            duration: 0
          })
        }
      }

      this.setData({
        chartData: processedData,
        loading: false
      })

      // 计算各项指标
      this.calculateAverageAndSuggestion(processedData)
      this.calculateStats(result.data)
      this.calculateAdvancedMetrics(result.data, days)

      // 计算最大显示值
      const durations = processedData.map(item => item.duration)
      const maxDur = Math.max(...durations, 10)
      this.setData({
        maxDuration: Math.ceil(maxDur) + 1
      })

    } catch (error) {
      console.error('加载数据失败：', error)
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
      this.setData({
        chartData: [],
        loading: false
      })
    }
  },

  /**
   * 计算高级指标
   */
  calculateAdvancedMetrics(records, days) {
    if (!records || records.length === 0) {
      this.setData({
        sleepEfficiency: null,
        socialJetlag: null,
        sleepDebt: null,
        bedtimeVariability: null,
        waketimeVariability: null,
        weekdayAvg: null,
        weekendAvg: null
      })
      return
    }

    // 分离工作日和周末数据
    const weekdayRecords = []
    const weekendRecords = []
    
    records.forEach(record => {
      const date = new Date(record.date)
      const dayOfWeek = date.getDay()
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        weekendRecords.push(record)
      } else {
        weekdayRecords.push(record)
      }
    })

    // 计算工作日和周末平均时长
    const calcAvg = (recs) => {
      if (recs.length === 0) return null
      const total = recs.reduce((sum, r) => sum + (r.duration || 0), 0)
      return parseFloat((total / recs.length).toFixed(1))
    }

    const weekdayAvg = calcAvg(weekdayRecords)
    const weekendAvg = calcAvg(weekendRecords)

    // 计算睡眠效率
    let totalSleep = 0
    let totalBed = 0
    records.forEach(record => {
      if (record.duration) {
        totalSleep += record.duration * 60 // 转换为分钟
        const fallAsleepDelay = record.fallAsleepDelay || 10
        const wakeMinutes = record.wakeMinutes || 0
        totalBed += (record.duration * 60) + fallAsleepDelay + wakeMinutes
      }
    })
    const sleepEfficiency = totalBed > 0 ? Math.round((totalSleep / totalBed) * 100) : null

    // 计算社会时差（中点睡眠时间的差异）
    const calcMidSleep = (recs) => {
      if (recs.length === 0) return null
      let total = 0
      let count = 0
      recs.forEach(r => {
        if (r.sleepStart && r.duration) {
          const [h, m] = r.sleepStart.split(':').map(Number)
          let startMin = h * 60 + m
          // 处理跨午夜的情况
          if (startMin > 18 * 60) startMin -= 24 * 60
          const midMin = startMin + (r.duration * 60) / 2
          total += midMin
          count++
        }
      })
      return count > 0 ? total / count : null
    }

    const weekdayMid = calcMidSleep(weekdayRecords)
    const weekendMid = calcMidSleep(weekendRecords)
    const socialJetlag = weekdayMid !== null && weekendMid !== null 
      ? Math.round(Math.abs(weekendMid - weekdayMid))
      : null

    // 计算睡眠负债
    const targetSleep = 7.5 // 目标睡眠时长（小时）
    const totalDuration = records.reduce((sum, r) => sum + (r.duration || 0), 0)
    const expectedSleep = (totalDuration / records.length) * days
    const actualDays = new Set(records.map(r => r.date)).size
    const sleepDebt = Math.max(0, (targetSleep * actualDays - totalDuration)).toFixed(1)

    // 计算变异性（标准差）
    const calcVariability = (times) => {
      if (times.length < 2) return null
      const avg = times.reduce((a, b) => a + b, 0) / times.length
      const squareDiffs = times.map(t => Math.pow(t - avg, 2))
      const avgSquareDiff = squareDiffs.reduce((a, b) => a + b, 0) / squareDiffs.length
      return Math.round(Math.sqrt(avgSquareDiff))
    }

    const bedtimes = records.filter(r => r.sleepStart).map(r => {
      const [h, m] = r.sleepStart.split(':').map(Number)
      let mins = h * 60 + m
      if (mins > 18 * 60) mins -= 24 * 60 // 标准化
      return mins
    })
    
    const waketimes = records.filter(r => r.sleepEnd).map(r => {
      const [h, m] = r.sleepEnd.split(':').map(Number)
      return h * 60 + m
    })

    const bedtimeVariability = calcVariability(bedtimes)
    const waketimeVariability = calcVariability(waketimes)

    this.setData({
      sleepEfficiency,
      socialJetlag,
      sleepDebt: parseFloat(sleepDebt),
      bedtimeVariability,
      waketimeVariability,
      weekdayAvg,
      weekendAvg,
      weekdayData: weekdayRecords,
      weekendData: weekendRecords
    })
  },

  /**
   * 格式化日期为 YYYY-MM-DD
   */
  formatDate(date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  /**
   * 格式化日期标签
   */
  formatDateLabel(date) {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    
    const targetDate = new Date(date)
    targetDate.setHours(0, 0, 0, 0)
    
    const diff = Math.floor((today - targetDate) / (1000 * 60 * 60 * 24))
    
    if (diff === 0) {
      return '今天'
    } else if (diff === 1) {
      return '昨天'
    } else {
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${month}-${day}`
    }
  },

  /**
   * 计算平均时长并生成建议
   */
  calculateAverageAndSuggestion(chartData) {
    const validData = chartData.filter(item => item.duration > 0)
    
    if (validData.length === 0) {
      this.setData({
        averageDuration: null,
        suggestion: '',
        suggestionType: ''
      })
      return
    }

    const total = validData.reduce((sum, item) => sum + item.duration, 0)
    const average = total / validData.length
    const averageRounded = parseFloat(average.toFixed(1))

    let suggestion = ''
    let suggestionType = ''
    
    if (average < 6) {
      suggestion = '您的睡眠时长不足，建议调整作息时间，保证充足睡眠。'
      suggestionType = 'bad'
    } else if (average >= 6 && average <= 8) {
      suggestion = '您的睡眠时长良好，请继续保持规律的作息习惯。'
      suggestionType = 'good'
    } else {
      suggestion = '您的睡眠时长偏长，如感到不适，建议适当减少睡眠时间。'
      suggestionType = 'normal'
    }

    this.setData({
      averageDuration: averageRounded,
      suggestion: suggestion,
      suggestionType: suggestionType
    })
  },

  /**
   * 计算统计信息
   */
  calculateStats(records) {
    if (!records || records.length === 0) {
      this.setData({
        statsLoaded: false,
        earliestSleepTime: '',
        latestWakeTime: '',
        qualityLevel: '',
        qualityText: ''
      })
      return
    }

    // 计算最早入睡时间
    let earliestSleep = null
    records.forEach(record => {
      if (record.sleepStart) {
        if (!earliestSleep || record.sleepStart < earliestSleep) {
          earliestSleep = record.sleepStart
        }
      }
    })

    // 计算最晚起床时间
    let latestWake = null
    records.forEach(record => {
      if (record.sleepEnd) {
        if (!latestWake || record.sleepEnd > latestWake) {
          latestWake = record.sleepEnd
        }
      }
    })

    // 计算睡眠质量等级
    const validRecords = records.filter(r => r.duration > 0)
    if (validRecords.length === 0) {
      this.setData({
        statsLoaded: true,
        earliestSleepTime: earliestSleep || '--',
        latestWakeTime: latestWake || '--',
        qualityLevel: '',
        qualityText: '暂无数据'
      })
      return
    }

    const avgDuration = validRecords.reduce((sum, r) => sum + r.duration, 0) / validRecords.length
    let qualityLevel = ''
    let qualityText = ''

    if (avgDuration < 6) {
      qualityLevel = 'bad'
      qualityText = '差'
    } else if (avgDuration >= 6 && avgDuration <= 8) {
      qualityLevel = 'good'
      qualityText = '良'
    } else {
      qualityLevel = 'excellent'
      qualityText = '优'
    }

    this.setData({
      statsLoaded: true,
      earliestSleepTime: earliestSleep || '--',
      latestWakeTime: latestWake || '--',
      qualityLevel: qualityLevel,
      qualityText: qualityText
    })
  },

  /**
   * 获取睡眠效率状态
   */
  getSELevel(se) {
    if (!se) return ''
    if (se >= 90) return 'good'
    if (se >= 85) return 'normal'
    if (se >= 75) return 'warning'
    return 'bad'
  },

  /**
   * 跳转到详细报告页
   */
  goToDetail() {
    wx.navigateTo({
      url: '/pages/analysisDetail/analysisDetail'
    })
  }
})
