// pages/mine/mine.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    userInfo: {},              // 用户信息
    recordDays: 0,            // 记录天数（distinct date count）
    averageDuration: null,    // 平均睡眠时长
    continuousDays: 0,         // 最近连续打卡天数
    totalRecords: 0,          // 总记录数
    earliestDate: '',         // 最早记录日期
    latestDate: '',           // 最近记录日期
    statsLoaded: false,        // 统计数据是否已加载
    loading: false            // 加载状态
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    // 尝试从本地存储获取用户信息
    const storedUserInfo = wx.getStorageSync('userInfo')
    if (storedUserInfo) {
      this.setData({
        userInfo: storedUserInfo
      })
    }
    
    // 加载统计数据
    this.loadStatistics()
  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    // 每次显示时刷新统计数据
    this.loadStatistics()
  },

  /**
   * 获取用户信息
   */
  getUserProfile() {
    wx.getUserProfile({
      desc: '用于完善用户资料',
      success: (res) => {
        // 保存用户信息
        wx.setStorageSync('userInfo', res.userInfo)
        this.setData({
          userInfo: res.userInfo
        })
        wx.showToast({
          title: '授权成功',
          icon: 'success'
        })
      },
      fail: (err) => {
        console.error('获取用户信息失败：', err)
        if (err.errMsg.includes('deny')) {
          wx.showToast({
            title: '需要授权才能使用',
            icon: 'none'
          })
        }
      }
    })
  },

  /**
   * 加载统计数据
   */
  async loadStatistics() {
    this.setData({
      loading: true
    })

    try {
      // 获取所有记录（当前用户的数据会根据云数据库权限自动过滤）
      const result = await db.collection('sleep_records')
        .orderBy('date', 'desc')
        .get()

      const records = result.data || []

      if (records.length === 0) {
        this.setData({
          recordDays: 0,
          averageDuration: null,
          continuousDays: 0,
          totalRecords: 0,
          earliestDate: '',
          latestDate: '',
          statsLoaded: true,
          loading: false
        })
        return
      }

      // 1. 计算记录天数（distinct date count）
      const uniqueDates = new Set()
      records.forEach(record => {
        uniqueDates.add(record.date)
      })
      const recordDays = uniqueDates.size

      // 2. 计算平均睡眠时长
      const totalDuration = records.reduce((sum, record) => sum + record.duration, 0)
      const averageDuration = parseFloat((totalDuration / records.length).toFixed(1))

      // 3. 计算连续打卡天数
      const continuousDays = this.calculateContinuousDays(records)

      // 4. 最早和最近记录日期
      const dates = Array.from(uniqueDates).sort()
      const earliestDate = dates[0] || ''
      const latestDate = dates[dates.length - 1] || ''

      this.setData({
        recordDays: recordDays,
        averageDuration: averageDuration,
        continuousDays: continuousDays,
        totalRecords: records.length,
        earliestDate: this.formatDateLabel(earliestDate),
        latestDate: this.formatDateLabel(latestDate),
        statsLoaded: true,
        loading: false
      })

    } catch (error) {
      console.error('加载统计数据失败：', error)
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
      this.setData({
        loading: false
      })
    }
  },

  /**
   * 计算连续打卡天数
   * 打卡定义为当日有记录
   */
  calculateContinuousDays(records) {
    if (records.length === 0) return 0

    // 获取所有唯一日期并排序（倒序）
    const uniqueDates = new Set()
    records.forEach(record => {
      uniqueDates.add(record.date)
    })
    const sortedDates = Array.from(uniqueDates).sort().reverse()

    if (sortedDates.length === 0) return 0

    // 检查今天是否有记录
    const today = this.formatDate(new Date())
    let continuousDays = 0
    
    if (sortedDates[0] === today) {
      // 如果今天有记录，从今天开始计算
      continuousDays = 1
      let currentDate = new Date(today)
      
      for (let i = 1; i < sortedDates.length; i++) {
        currentDate.setDate(currentDate.getDate() - 1)
        const expectedDate = this.formatDate(currentDate)
        
        if (sortedDates[i] === expectedDate) {
          continuousDays++
        } else {
          break
        }
      }
    } else {
      // 如果今天没有记录，检查昨天是否有记录
      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)
      const yesterdayStr = this.formatDate(yesterday)
      
      if (sortedDates[0] === yesterdayStr) {
        continuousDays = 1
        let currentDate = new Date(yesterdayStr)
        
        for (let i = 1; i < sortedDates.length; i++) {
          currentDate.setDate(currentDate.getDate() - 1)
          const expectedDate = this.formatDate(currentDate)
          
          if (sortedDates[i] === expectedDate) {
            continuousDays++
          } else {
            break
          }
        }
      }
    }

    return continuousDays
  },

  /**
   * 格式化日期为 YYYY-MM-DD
   */
  formatDate(date) {
    if (typeof date === 'string') {
      return date
    }
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  /**
   * 格式化日期标签
   */
  formatDateLabel(dateStr) {
    if (!dateStr) return ''
    
    const date = new Date(dateStr)
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  /**
   * 清空所有记录
   */
  clearRecords() {
    wx.showModal({
      title: '确认清空',
      content: '确定要清空所有睡眠记录吗？此操作不可恢复！',
      confirmText: '确认清空',
      confirmColor: '#f44336',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({
            title: '清空中...',
            mask: true
          })

          try {
            // 获取所有记录ID
            const result = await db.collection('sleep_records').get()
            const records = result.data || []

            if (records.length === 0) {
              wx.hideLoading()
              wx.showToast({
                title: '没有可清空的记录',
                icon: 'none'
              })
              return
            }

            // 批量删除（每次最多删除20条）
            const batchSize = 20
            let deletedCount = 0

            for (let i = 0; i < records.length; i += batchSize) {
              const batch = records.slice(i, i + batchSize)
              const deletePromises = batch.map(record => 
                db.collection('sleep_records').doc(record._id).remove()
              )
              await Promise.all(deletePromises)
              deletedCount += batch.length
            }

            wx.hideLoading()
            wx.showToast({
              title: `已清空 ${deletedCount} 条记录`,
              icon: 'success'
            })

            // 刷新统计数据
            this.loadStatistics()

          } catch (error) {
            console.error('清空记录失败：', error)
            wx.hideLoading()
            
            // 检查是否是权限问题
            if (error.errMsg && error.errMsg.includes('permission')) {
              wx.showModal({
                title: '权限不足',
                content: '清空记录需要相应的数据库权限。请检查云数据库权限设置，或联系管理员。',
                showCancel: false
              })
            } else {
              wx.showToast({
                title: '清空失败，请重试',
                icon: 'none',
                duration: 2000
              })
            }
          }
        }
      }
    })
  }
})
