// pages/suggest/suggest.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    averageDuration: null,      // 平均睡眠时长
    suggestionText: '',         // 建议文本
    loading: false,              // 加载状态
    checklist: [                 // 睡前准备清单
      {
        title: '保持规律的作息时间',
        description: '尽量每天在同一时间入睡和起床，包括周末。规律的作息有助于调节生物钟，提高睡眠质量。建议固定入睡时间前后不超过30分钟。',
        expanded: false
      },
      {
        title: '睡前1小时避免使用电子设备',
        description: '手机、电脑等电子设备的蓝光会抑制褪黑素分泌，影响入睡。建议睡前1小时关闭电子设备，可以选择阅读纸质书籍或听轻音乐来放松身心。',
        expanded: false
      },
      {
        title: '营造舒适的睡眠环境',
        description: '保持卧室温度适宜（18-22°C），光线昏暗，安静无噪音。可以选择遮光窗帘、耳塞等辅助工具。舒适的床垫和枕头也是良好睡眠的重要保障。',
        expanded: false
      }
    ],
    relaxationTechniques: [      // 放松技巧
      {
        name: '4-7-8 呼吸法',
        subtitle: '快速入眠的经典方法',
        steps: [
          { number: '1', text: '用鼻子安静地吸气，数4秒' },
          { number: '2', text: '屏住呼吸，数7秒' },
          { number: '3', text: '用嘴巴呼气，数8秒' },
          { number: '4', text: '重复这个循环4-8次' }
        ],
        expanded: false
      },
      {
        name: '渐进式肌肉放松',
        subtitle: '缓解身体紧张',
        steps: [
          { number: '1', text: '从脚趾开始，绷紧肌肉5秒' },
          { number: '2', text: '然后完全放松，感受紧张释放' },
          { number: '3', text: '依次向上：小腿、大腿、腹部、手臂、肩膀' },
          { number: '4', text: '最后到面部肌肉，全身放松' }
        ],
        expanded: false
      },
      {
        name: '冥想引导',
        subtitle: '平静思绪',
        steps: [
          { number: '1', text: '闭上眼睛，专注于呼吸' },
          { number: '2', text: '当思绪飘走时，温和地拉回注意力' },
          { number: '3', text: '想象一个宁静的场景（如海滩、森林）' },
          { number: '4', text: '保持10-15分钟，让心灵平静下来' }
        ],
        expanded: false
      }
    ]
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    // 加载数据
    this.loadAverageDuration()
  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    // 每次显示时刷新数据
    this.loadAverageDuration()
  },

  /**
   * 生命周期函数--监听页面初次渲染完成
   */
  onReady() {
    // 启用分享功能
    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline']
    })
  },

  /**
   * 加载最近7天的平均睡眠时长
   */
  async loadAverageDuration() {
    this.setData({
      loading: true
    })

    try {
      // 获取最近 7 天的日期范围
      const today = new Date()
      const sevenDaysAgo = new Date(today)
      sevenDaysAgo.setDate(today.getDate() - 6) // 包括今天共 7 天

      const startDate = this.formatDate(sevenDaysAgo)
      const endDate = this.formatDate(today)

      // 查询最近 7 天的记录
      const result = await db.collection('sleep_records')
        .where({
          date: db.command.gte(startDate).and(db.command.lte(endDate))
        })
        .get()

      // 计算平均时长
      if (result.data && result.data.length > 0) {
        // 按日期分组，计算每天的平均值
        const dateMap = new Map()
        result.data.forEach(record => {
          const date = record.date
          if (!dateMap.has(date)) {
            dateMap.set(date, [])
          }
          dateMap.get(date).push(record.duration)
        })

        // 计算每天的平均值，然后计算总平均
        const dailyAverages = []
        dateMap.forEach((durations, date) => {
          const avg = durations.reduce((a, b) => a + b, 0) / durations.length
          dailyAverages.push(avg)
        })

        const totalAverage = dailyAverages.reduce((a, b) => a + b, 0) / dailyAverages.length
        const averageRounded = parseFloat(totalAverage.toFixed(1))

        // 生成建议文本
        const suggestion = this.generateSuggestion(averageRounded)

        this.setData({
          averageDuration: averageRounded,
          suggestionText: suggestion,
          loading: false
        })
      } else {
        this.setData({
          averageDuration: null,
          suggestionText: '',
          loading: false
        })
      }

    } catch (error) {
      console.error('加载数据失败：', error)
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
      this.setData({
        averageDuration: null,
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
   * 根据平均时长生成建议
   */
  generateSuggestion(average) {
    if (average < 6) {
      return '您的平均睡眠时长不足 6 小时，这可能会影响您的身体健康和日常表现。建议您：\n1. 逐步提前入睡时间，每天提前15-30分钟\n2. 避免午睡时间过长（超过30分钟）\n3. 增加白天运动量，有助于晚上入睡\n4. 避免睡前3小时内摄入咖啡因或大量食物\n\n充足的睡眠对于恢复体力、提高免疫力非常重要，请务必重视。'
    } else if (average >= 6 && average <= 8) {
      return '恭喜！您的睡眠时长在健康范围内（6-8小时）。建议您：\n1. 继续保持规律的作息习惯\n2. 关注睡眠质量，而不仅仅是时长\n3. 保持睡前放松的习惯\n4. 注意观察身体状态，如有异常及时调整\n\n良好的睡眠习惯是健康生活的基础，请继续保持。'
    } else {
      return '您的睡眠时长超过 8 小时。虽然睡眠充足，但过长的睡眠可能表明：\n1. 睡眠质量不佳，需要更长的休息来恢复\n2. 可能存在睡眠障碍，建议关注深度睡眠\n3. 如感到疲劳或不适，建议检查睡眠环境和习惯\n\n如果长期睡眠时长超过 9 小时且感到疲惫，建议咨询专业医生。'
    }
  },

  /**
   * 切换清单项展开/收起
   */
  toggleChecklist(e) {
    const index = e.currentTarget.dataset.index
    const checklist = this.data.checklist
    checklist[index].expanded = !checklist[index].expanded
    
    this.setData({
      checklist: checklist
    })
  },

  /**
   * 切换放松技巧展开/收起
   */
  toggleRelaxation(e) {
    const index = e.currentTarget.dataset.index
    const relaxationTechniques = this.data.relaxationTechniques
    relaxationTechniques[index].expanded = !relaxationTechniques[index].expanded
    
    this.setData({
      relaxationTechniques: relaxationTechniques
    })
  },

  /**
   * 用户点击右上角分享
   */
  onShareAppMessage() {
    return {
      title: '睡眠助手 - 改善您的睡眠质量',
      path: '/pages/suggest/suggest',
      imageUrl: '/images/suggest-bg.png'
    }
  },

  /**
   * 分享到朋友圈
   */
  onShareTimeline() {
    return {
      title: '睡眠助手 - 改善您的睡眠质量',
      imageUrl: '/images/suggest-bg.png'
    }
  }
})
