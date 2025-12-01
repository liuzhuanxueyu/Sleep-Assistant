// pages/addRecord/addRecord.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    recordId: '',
    isEdit: false,
    date: '',
    sleepStart: '',
    sleepEnd: '',
    duration: '',
    remark: '',
    canSave: false,
    loading: false,
    btnIconPath: '/images/save.png',
    
    // 标签系统
    selectedTags: [],
    availableTags: [
      { id: 'caffeine', name: '咖啡因', icon: '☕', category: 'intake' },
      { id: 'alcohol', name: '饮酒', icon: '🍷', category: 'intake' },
      { id: 'late_meal', name: '晚餐过晚', icon: '🍽️', category: 'intake' },
      { id: 'exercise', name: '运动', icon: '🏃', category: 'activity' },
      { id: 'screen_time', name: '长时间看屏幕', icon: '📱', category: 'activity' },
      { id: 'stress', name: '压力大', icon: '😰', category: 'mood' },
      { id: 'anxiety', name: '焦虑', icon: '😟', category: 'mood' },
      { id: 'happy', name: '心情愉快', icon: '😊', category: 'mood' },
      { id: 'nap', name: '午睡', icon: '💤', category: 'sleep' },
      { id: 'nightmare', name: '噩梦', icon: '😱', category: 'sleep' },
      { id: 'woke_up', name: '夜醒', icon: '👁️', category: 'sleep' },
      { id: 'snoring', name: '打鼾', icon: '😴', category: 'sleep' }
    ],
    
    // 入睡延迟和夜醒
    fallAsleepDelay: 10,
    wakeCount: 0,
    wakeMinutes: 0,
    
    // 睡眠质量评分
    qualityRating: 3,
    qualityOptions: [
      { value: 1, label: '很差', icon: '😫' },
      { value: 2, label: '较差', icon: '😞' },
      { value: 3, label: '一般', icon: '😐' },
      { value: 4, label: '较好', icon: '🙂' },
      { value: 5, label: '很好', icon: '😊' }
    ],
    
    // 主题
    theme: 'light'
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    // 初始化主题
    const app = getApp()
    this.setData({ theme: app.getTheme() })
    
    const id = options.id
    if (id) {
      // 编辑模式
      this.setData({
        recordId: id,
        isEdit: true,
        btnIconPath: '/images/edit.png'
      })
      this.loadRecord(id)
    } else {
      // 新增模式
      const today = this.formatDate(new Date())
      this.setData({
        date: today,
        btnIconPath: '/images/save.png'
      })
    }
  },

  /**
   * 加载记录数据（编辑模式）
   */
  async loadRecord(id) {
    this.setData({
      loading: true
    })

    try {
      const result = await db.collection('sleep_records').doc(id).get()

      if (!result.data) {
        throw new Error('记录不存在')
      }

      const record = result.data
      this.setData({
        date: record.date,
        sleepStart: record.sleepStart,
        sleepEnd: record.sleepEnd,
        duration: record.duration ? record.duration.toString() : '',
        remark: record.remark || '',
        selectedTags: record.tags || [],
        fallAsleepDelay: record.fallAsleepDelay || 10,
        wakeCount: record.wakeCount || 0,
        wakeMinutes: record.wakeMinutes || 0,
        qualityRating: record.qualityRating || 3,
        canSave: true,
        loading: false
      })

    } catch (error) {
      console.error('加载记录失败：', error)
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
    this.setData({
      date: e.detail.value
    })
  },

  /**
   * 入睡时间选择变化
   */
  onSleepStartChange(e) {
    this.setData({
      sleepStart: e.detail.value
    })
    this.calculateDuration()
  },

  /**
   * 起床时间选择变化
   */
  onSleepEndChange(e) {
    this.setData({
      sleepEnd: e.detail.value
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
   * 切换标签选择
   */
  toggleTag(e) {
    const tagId = e.currentTarget.dataset.id
    const selectedTags = [...this.data.selectedTags]
    
    const index = selectedTags.indexOf(tagId)
    if (index > -1) {
      selectedTags.splice(index, 1)
    } else {
      selectedTags.push(tagId)
    }
    
    this.setData({ selectedTags })
  },

  /**
   * 调整入睡延迟
   */
  adjustFallAsleepDelay(e) {
    const action = e.currentTarget.dataset.action
    let delay = this.data.fallAsleepDelay
    
    if (action === 'plus') {
      delay = Math.min(delay + 5, 120)
    } else {
      delay = Math.max(delay - 5, 0)
    }
    
    this.setData({ fallAsleepDelay: delay })
  },

  /**
   * 调整夜醒次数
   */
  adjustWakeCount(e) {
    const action = e.currentTarget.dataset.action
    let count = this.data.wakeCount
    
    if (action === 'plus') {
      count = Math.min(count + 1, 10)
    } else {
      count = Math.max(count - 1, 0)
    }
    
    this.setData({ wakeCount: count })
  },

  /**
   * 调整夜醒时长
   */
  adjustWakeMinutes(e) {
    const action = e.currentTarget.dataset.action
    let minutes = this.data.wakeMinutes
    
    if (action === 'plus') {
      minutes = Math.min(minutes + 5, 180)
    } else {
      minutes = Math.max(minutes - 5, 0)
    }
    
    this.setData({ wakeMinutes: minutes })
  },

  /**
   * 选择睡眠质量
   */
  selectQuality(e) {
    const value = e.currentTarget.dataset.value
    this.setData({ qualityRating: value })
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
      const [startHour, startMin] = sleepStart.split(':').map(Number)
      const [endHour, endMin] = sleepEnd.split(':').map(Number)
      
      let startTotalMin = startHour * 60 + startMin
      let endTotalMin = endHour * 60 + endMin
      
      if (endTotalMin < startTotalMin) {
        endTotalMin += 24 * 60
      }
      
      const durationMinutes = endTotalMin - startTotalMin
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
   * 保存记录
   */
  async saveRecord() {
    const { 
      date, sleepStart, sleepEnd, duration, remark, canSave, isEdit, recordId,
      selectedTags, fallAsleepDelay, wakeCount, wakeMinutes, qualityRating
    } = this.data
    
    if (!canSave) {
      wx.showToast({
        title: '请选择入睡和起床时间',
        icon: 'none'
      })
      return
    }

    if (!sleepStart || !sleepEnd || !date) {
      wx.showToast({
        title: '请完整填写信息',
        icon: 'none'
      })
      return
    }

    wx.showLoading({
      title: isEdit ? '更新中...' : '保存中...'
    })

    try {
      const recordData = {
        date: date,
        sleepStart: sleepStart,
        sleepEnd: sleepEnd,
        duration: parseFloat(duration),
        remark: remark || '',
        tags: selectedTags,
        fallAsleepDelay: fallAsleepDelay,
        wakeCount: wakeCount,
        wakeMinutes: wakeMinutes,
        qualityRating: qualityRating
      }

      if (isEdit) {
        // 更新记录
        await db.collection('sleep_records').doc(recordId).update({
          data: recordData
        })
      } else {
        // 新增记录
        recordData.createTime = new Date()
        recordData.confirmed = true // 手动添加的记录默认已确认
        await db.collection('sleep_records').add({
          data: recordData
        })
      }

      wx.hideLoading()
      wx.showToast({
        title: isEdit ? '更新成功' : '保存成功',
        icon: 'success'
      })

      setTimeout(() => {
        wx.navigateBack()
      }, 1500)

    } catch (error) {
      console.error('保存失败：', error)
      wx.hideLoading()
      wx.showToast({
        title: '保存失败，请重试',
        icon: 'none',
        duration: 2000
      })
    }
  }
})
