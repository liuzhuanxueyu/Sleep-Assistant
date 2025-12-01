// pages/record/record.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    selectedDate: '',      // 选中的日期
    sleepStart: '',        // 入睡时间
    sleepEnd: '',          // 起床时间
    duration: '',          // 睡眠时长
    remark: '',            // 备注
    records: [],           // 今日记录列表
    loading: false,        // 加载状态
    canSave: false,        // 是否可以保存
    
    // 待确认记录
    pendingRecords: [],    // 待确认记录列表
    hasPending: false,     // 是否有待确认记录
    
    // 主题
    theme: 'light'
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    // 设置默认日期为今天
    const today = this.formatDate(new Date())
    this.setData({
      selectedDate: today
    })
    
    // 加载待确认记录
    this.loadPendingRecords()
    // 加载当日记录
    this.loadTodayRecords(today)
  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    // 初始化主题
    const app = getApp()
    this.setData({ theme: app.getTheme() })
    
    // 每次显示时重新加载记录
    this.loadPendingRecords()
    if (this.data.selectedDate) {
      this.loadTodayRecords(this.data.selectedDate)
    }
  },

  // 主题变化回调
  onThemeChange(theme) {
    this.setData({ theme })
  },

  /**
   * 加载待确认记录
   */
  async loadPendingRecords() {
    try {
      const result = await db.collection('sleep_records')
        .where({
          confirmed: db.command.neq(true)
        })
        .orderBy('date', 'desc')
        .limit(10)
        .get()
      
      const pendingRecords = result.data || []
      
      this.setData({
        pendingRecords,
        hasPending: pendingRecords.length > 0
      })
    } catch (error) {
      console.error('加载待确认记录失败：', error)
    }
  },

  /**
   * 确认单条记录
   */
  confirmRecord(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    
    // 跳转到编辑页面
    wx.navigateTo({
      url: `/pages/addRecord/addRecord?id=${id}`
    })
  },

  /**
   * 快速确认（不编辑）
   */
  async quickConfirm(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    
    wx.showLoading({ title: '确认中...' })
    
    try {
      await db.collection('sleep_records').doc(id).update({
        data: {
          confirmed: true
        }
      })
      
      wx.hideLoading()
      wx.showToast({
        title: '已确认',
        icon: 'success'
      })
      
      // 刷新列表
      this.loadPendingRecords()
      this.loadTodayRecords(this.data.selectedDate)
    } catch (error) {
      console.error('确认失败：', error)
      wx.hideLoading()
      wx.showToast({
        title: '确认失败',
        icon: 'none'
      })
    }
  },

  /**
   * 批量确认所有待确认记录
   */
  confirmAllPending() {
    const count = this.data.pendingRecords.length
    if (count === 0) return
    
    wx.showModal({
      title: '批量确认',
      content: `确定要确认全部 ${count} 条记录吗？`,
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '确认中...' })
          
          try {
            const promises = this.data.pendingRecords.map(record => 
              db.collection('sleep_records').doc(record._id).update({
                data: { confirmed: true }
              })
            )
            
            await Promise.all(promises)
            
            wx.hideLoading()
            wx.showToast({
              title: '全部确认完成',
              icon: 'success'
            })
            
            // 刷新列表
            this.loadPendingRecords()
            this.loadTodayRecords(this.data.selectedDate)
          } catch (error) {
            console.error('批量确认失败：', error)
            wx.hideLoading()
            wx.showToast({
              title: '确认失败',
              icon: 'none'
            })
          }
        }
      }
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
   * 日期选择变化
   */
  onDateChange(e) {
    const date = e.detail.value
    this.setData({
      selectedDate: date,
      records: []  // 清空当前记录列表
    })
    // 加载选中日期的记录
    this.loadTodayRecords(date)
  },

  /**
   * 入睡时间选择变化
   */
  onSleepStartChange(e) {
    const sleepStart = e.detail.value
    this.setData({
      sleepStart: sleepStart
    })
    this.calculateDuration()
  },

  /**
   * 起床时间选择变化
   */
  onSleepEndChange(e) {
    const sleepEnd = e.detail.value
    this.setData({
      sleepEnd: sleepEnd
    })
    this.calculateDuration()
  },

  /**
   * 备注输入
   */
  onRemarkInput(e) {
    this.setData({
      remark: e.detail.value
    })
  },

  /**
   * 计算睡眠时长（支持跨天）
   */
  calculateDuration() {
    const { sleepStart, sleepEnd } = this.data
    
    if (!sleepStart || !sleepEnd) {
      this.setData({
        duration: '',
        canSave: false
      })
      return
    }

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
      const durationHours = (durationMinutes / 60).toFixed(1)
      
      this.setData({
        duration: durationHours,
        canSave: true
      })
    } catch (error) {
      console.error('计算时长失败：', error)
      wx.showToast({
        title: '时间格式错误',
        icon: 'none'
      })
      this.setData({
        duration: '',
        canSave: false
      })
    }
  },

  /**
   * 跳转到添加记录页
   */
  goToAddRecord() {
    wx.navigateTo({
      url: '/pages/addRecord/addRecord'
    })
  },

  /**
   * 保存记录
   */
  async saveRecord() {
    const { selectedDate, sleepStart, sleepEnd, duration, remark, canSave } = this.data
    
    if (!canSave) {
      wx.showToast({
        title: '请选择入睡和起床时间',
        icon: 'none'
      })
      return
    }

    if (!sleepStart || !sleepEnd) {
      wx.showToast({
        title: '请完整填写时间信息',
        icon: 'none'
      })
      return
    }

    wx.showLoading({
      title: '保存中...'
    })

    try {
      // 写入云数据库
      const result = await db.collection('sleep_records').add({
        data: {
          date: selectedDate,
          sleepStart: sleepStart,
          sleepEnd: sleepEnd,
          duration: parseFloat(duration),
          remark: remark || '',
          confirmed: true,  // 手动添加的记录默认已确认
          createTime: new Date()
        }
      })

      wx.hideLoading()
      wx.showToast({
        title: '保存成功',
        icon: 'success'
      })

      // 清空表单
      this.setData({
        sleepStart: '',
        sleepEnd: '',
        duration: '',
        remark: '',
        canSave: false
      })

      // 重新加载记录
      this.loadTodayRecords(selectedDate)

    } catch (error) {
      console.error('保存失败：', error)
      wx.hideLoading()
      wx.showToast({
        title: '保存失败，请重试',
        icon: 'none',
        duration: 2000
      })
    }
  },

  /**
   * 加载指定日期的记录
   */
  async loadTodayRecords(date) {
    if (!date) return

    this.setData({
      loading: true
    })

    try {
      const result = await db.collection('sleep_records')
        .where({
          date: date
        })
        .orderBy('createTime', 'desc')
        .get()

      this.setData({
        records: result.data || [],
        loading: false
      })

    } catch (error) {
      console.error('加载记录失败：', error)
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
      this.setData({
        records: [],
        loading: false
      })
    }
  },

  /**
   * 跳转到记录详情页
   */
  goDetail(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return

    wx.navigateTo({
      url: `/pages/recordDetail/recordDetail?id=${id}`
    })
  },

  /**
   * 编辑记录
   */
  editRecord(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    
    wx.navigateTo({
      url: `/pages/addRecord/addRecord?id=${id}`
    })
  },

  /**
   * 删除记录
   */
  deleteRecord(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return

    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条记录吗？',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({
            title: '删除中...'
          })

          try {
            await db.collection('sleep_records').doc(id).remove()
            
            wx.hideLoading()
            wx.showToast({
              title: '删除成功',
              icon: 'success'
            })

            // 重新加载记录
            this.loadPendingRecords()
            this.loadTodayRecords(this.data.selectedDate)

          } catch (error) {
            console.error('删除失败：', error)
            wx.hideLoading()
            wx.showToast({
              title: '删除失败，请重试',
              icon: 'none'
            })
          }
        }
      }
    })
  }
})
