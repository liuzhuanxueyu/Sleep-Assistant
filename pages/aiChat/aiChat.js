// pages/aiChat/aiChat.js
const db = wx.cloud.database()

Page({
  data: {
    // API 配置
    apiKeySet: false,
    apiKeyInput: '',
    showApiKey: false,
    currentModel: '',
    selectedModelIndex: 0,
    modelList: [
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini (推荐)', endpoint: 'https://aihubmix.com/v1/chat/completions' },
      { id: 'deepseek-chat', name: 'DeepSeek Chat', endpoint: 'https://aihubmix.com/v1/chat/completions' },
      { id: 'qwen-turbo', name: '通义千问 Turbo', endpoint: 'https://aihubmix.com/v1/chat/completions' }
    ],
    
    // 聊天相关
    messages: [],
    inputValue: '',
    scrollToMessage: '',
    isLoading: false,
    
    // 设置弹窗
    showSettingsModal: false,
    
    // 睡眠数据
    sleepData: null,
    
    // 主题
    theme: 'light'
  },

  onLoad() {
    this.loadApiConfig()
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
   * 加载 API 配置
   */
  loadApiConfig() {
    const apiKey = wx.getStorageSync('aiHubMix_apiKey')
    const modelIndex = wx.getStorageSync('aiHubMix_modelIndex') || 0
    
    if (apiKey) {
      this.setData({
        apiKeySet: true,
        apiKeyInput: apiKey,
        selectedModelIndex: modelIndex,
        currentModel: this.data.modelList[modelIndex].name
      })
    }
  },

  /**
   * 加载睡眠数据
   */
  async loadSleepData() {
    try {
      const today = new Date()
      const thirtyDaysAgo = new Date(today)
      thirtyDaysAgo.setDate(today.getDate() - 29)
      
      const result = await db.collection('sleep_records')
        .where({
          date: db.command.gte(this.formatDate(thirtyDaysAgo))
        })
        .orderBy('date', 'desc')
        .get()
      
      this.setData({
        sleepData: result.data || []
      })
    } catch (error) {
      console.error('加载睡眠数据失败：', error)
    }
  },

  /**
   * API Key 输入
   */
  onApiKeyInput(e) {
    this.setData({
      apiKeyInput: e.detail.value
    })
  },

  /**
   * 切换显示 API Key
   */
  toggleShowApiKey() {
    this.setData({
      showApiKey: !this.data.showApiKey
    })
  },

  /**
   * 模型选择变化
   */
  onModelChange(e) {
    const index = e.detail.value
    this.setData({
      selectedModelIndex: index,
      currentModel: this.data.modelList[index].name
    })
  },

  /**
   * 保存 API Key
   */
  saveApiKey() {
    const { apiKeyInput, selectedModelIndex } = this.data
    
    if (!apiKeyInput || apiKeyInput.trim() === '') {
      wx.showToast({
        title: '请输入 API Key',
        icon: 'none'
      })
      return
    }
    
    wx.setStorageSync('aiHubMix_apiKey', apiKeyInput.trim())
    wx.setStorageSync('aiHubMix_modelIndex', selectedModelIndex)
    
    this.setData({
      apiKeySet: true,
      currentModel: this.data.modelList[selectedModelIndex].name
    })
    
    wx.showToast({
      title: '配置已保存',
      icon: 'success'
    })
  },

  /**
   * 显示 API 帮助
   */
  showApiHelp() {
    wx.showModal({
      title: '获取 API Key',
      content: '1. 访问 aihubmix.com\n2. 注册账号并登录\n3. 在控制台创建 API Key\n4. 复制 Key 到此处',
      showCancel: false,
      confirmText: '知道了'
    })
  },

  /**
   * 显示设置弹窗
   */
  showSettings() {
    this.setData({
      showSettingsModal: true
    })
  },

  /**
   * 隐藏设置弹窗
   */
  hideSettings() {
    this.setData({
      showSettingsModal: false
    })
  },

  /**
   * 保存设置
   */
  saveSettings() {
    this.saveApiKey()
    this.hideSettings()
  },

  /**
   * 清除 API Key
   */
  clearApiKey() {
    wx.showModal({
      title: '确认清除',
      content: '确定要清除 API Key 吗？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('aiHubMix_apiKey')
          this.setData({
            apiKeySet: false,
            apiKeyInput: '',
            showSettingsModal: false
          })
          wx.showToast({
            title: '已清除',
            icon: 'success'
          })
        }
      }
    })
  },

  /**
   * 清空聊天
   */
  clearChat() {
    wx.showModal({
      title: '清空对话',
      content: '确定要清空所有对话记录吗？',
      success: (res) => {
        if (res.confirm) {
          this.setData({
            messages: []
          })
        }
      }
    })
  },

  /**
   * 快捷分析
   */
  quickAnalysis(e) {
    const range = parseInt(e.currentTarget.dataset.range)
    const rangeText = range === 7 ? '7天' : (range === 14 ? '14天' : '30天')
    
    this.sendAnalysisRequest(range, `请分析我近${rangeText}的睡眠数据，给出详细的分析报告和改善建议。`)
  },

  /**
   * 快捷问题
   */
  askQuestion(e) {
    const question = e.currentTarget.dataset.question
    
    if (question === 'improve') {
      this.sendAnalysisRequest(14, '根据我的睡眠数据，请给出具体的睡眠改善方案，包括作息时间调整、睡前习惯建议等。')
    }
  },

  /**
   * 引导问题点击（无数据时）
   */
  askGuideQuestion(e) {
    const question = e.currentTarget.dataset.question
    if (question) {
      this.sendChatMessage(question)
    }
  },

  /**
   * 发送分析请求
   */
  async sendAnalysisRequest(days, userMessage) {
    if (this.data.isLoading) return
    
    const sleepData = this.prepareSleepData(days)
    
    if (!sleepData || sleepData.records.length === 0) {
      wx.showToast({
        title: `近${days}天暂无睡眠记录`,
        icon: 'none'
      })
      return
    }
    
    // 添加用户消息
    const userMsgId = Date.now()
    const messages = [...this.data.messages, {
      id: userMsgId,
      role: 'user',
      content: userMessage
    }, {
      id: userMsgId + 1,
      role: 'loading'
    }]
    
    this.setData({
      messages,
      isLoading: true,
      scrollToMessage: `msg-${userMsgId + 1}`
    })
    
    try {
      const response = await this.callAiApi(sleepData, userMessage)
      
      // 移除 loading，添加 AI 响应
      const newMessages = this.data.messages.filter(m => m.role !== 'loading')
      
      // 尝试解析结构化响应
      let analysisData = null
      let content = response
      
      try {
        // 尝试从响应中提取 JSON
        const jsonMatch = response.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          analysisData = JSON.parse(jsonMatch[0])
          content = ''
        }
      } catch (e) {
        // 如果解析失败，使用原始文本
        content = response
      }
      
      newMessages.push({
        id: Date.now(),
        role: 'assistant',
        content: content,
        analysisData: analysisData
      })
      
      this.setData({
        messages: newMessages,
        isLoading: false,
        scrollToMessage: `msg-${Date.now()}`
      })
      
    } catch (error) {
      console.error('AI 请求失败：', error)
      
      const newMessages = this.data.messages.filter(m => m.role !== 'loading')
      newMessages.push({
        id: Date.now(),
        role: 'assistant',
        content: `抱歉，请求失败：${error.message || '网络错误，请稍后重试'}`
      })
      
      this.setData({
        messages: newMessages,
        isLoading: false
      })
    }
  },

  /**
   * 准备睡眠数据摘要
   */
  prepareSleepData(days) {
    const { sleepData } = this.data
    if (!sleepData || sleepData.length === 0) return null
    
    const today = new Date()
    const startDate = new Date(today)
    startDate.setDate(today.getDate() - days + 1)
    const startDateStr = this.formatDate(startDate)
    
    // 筛选指定天数的数据
    const records = sleepData.filter(r => r.date >= startDateStr)
    
    if (records.length === 0) return null
    
    // 计算统计指标
    let totalDuration = 0
    let totalBedTime = 0
    let weekdayRecords = []
    let weekendRecords = []
    
    records.forEach(r => {
      totalDuration += r.duration || 0
      totalBedTime += (r.duration || 0) + ((r.fallAsleepDelay || 10) / 60)
      
      const date = new Date(r.date)
      const dayOfWeek = date.getDay()
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        weekendRecords.push(r)
      } else {
        weekdayRecords.push(r)
      }
    })
    
    const avgDuration = (totalDuration / records.length).toFixed(1)
    const avgBedTime = (totalBedTime / records.length).toFixed(1)
    const sleepEfficiency = Math.round((totalDuration / totalBedTime) * 100)
    
    // 计算社会时差
    const calcMidSleep = (recs) => {
      if (recs.length === 0) return null
      let total = 0
      recs.forEach(r => {
        if (r.sleepStart) {
          const [h, m] = r.sleepStart.split(':').map(Number)
          let startMin = h * 60 + m
          if (startMin > 720) startMin -= 1440 // 处理跨天
          const midMin = startMin + (r.duration || 0) * 30
          total += midMin
        }
      })
      return total / recs.length
    }
    
    const weekdayMid = calcMidSleep(weekdayRecords)
    const weekendMid = calcMidSleep(weekendRecords)
    const socialJetlag = weekdayMid && weekendMid ? Math.abs(Math.round(weekendMid - weekdayMid)) : null
    
    // 计算睡眠负债
    const targetSleep = 7.5
    const sleepDebt = Math.max(0, (targetSleep * days - totalDuration)).toFixed(1)
    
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
      return h * 60 + m
    })
    const waketimes = records.filter(r => r.sleepEnd).map(r => {
      const [h, m] = r.sleepEnd.split(':').map(Number)
      return h * 60 + m
    })
    
    const bedtimeVariability = calcVariability(bedtimes)
    const waketimeVariability = calcVariability(waketimes)
    
    return {
      range: days,
      recordCount: records.length,
      avgSleepHours: avgDuration,
      avgBedHours: avgBedTime,
      sleepEfficiency: sleepEfficiency,
      socialJetlagMin: socialJetlag,
      sleepDebtHours: sleepDebt,
      bedtimeVariabilityMin: bedtimeVariability,
      waketimeVariabilityMin: waketimeVariability,
      records: records.slice(0, 14).map(r => ({
        date: r.date,
        sleepStart: r.sleepStart,
        sleepEnd: r.sleepEnd,
        duration: r.duration,
        tags: r.tags || []
      }))
    }
  },

  /**
   * 调用 AI API
   */
  async callAiApi(sleepData, userMessage) {
    const apiKey = wx.getStorageSync('aiHubMix_apiKey')
    const { selectedModelIndex, modelList } = this.data
    const model = modelList[selectedModelIndex]
    
    const systemPrompt = `你是一个专业的睡眠健康顾问，遵循CBT-I（认知行为治疗-失眠症）原则，提供非医疗性质的睡眠建议。

请基于用户的睡眠数据进行分析，并输出JSON格式的结构化建议：

{
  "summary": "问题概述（不超过120字）",
  "risks": ["风险点1", "风险点2"],
  "recommendations": [
    {"title": "建议标题", "detail": "具体内容", "metric": "相关指标", "target": "目标值"}
  ],
  "nextWeekPlan": {
    "fixedWake": "07:00",
    "bedWindow": {"start": "23:00", "end": "23:30"},
    "windDown": ["呼吸训练5分钟", "拉伸5分钟"],
    "reminders": ["22:00 停止咖啡因"]
  },
  "keyMetrics": {
    "avgSleepHours": 数值,
    "avgSE": 百分比数值,
    "socialJetlagMin": 分钟数,
    "variabilityBedMin": 分钟数,
    "sleepDebtHours": 小时数
  },
  "shareText": "可分享的简短总结（不超过100字）"
}

重要提示：
- 睡眠效率目标 ≥ 85%
- 社会时差应 < 60 分钟
- 就寝时间变异性应 < 30 分钟
- 建议要具体、可执行、可量化`

    const dataPrompt = `
用户睡眠数据摘要（近${sleepData.range}天）：
- 记录天数：${sleepData.recordCount}天
- 平均睡眠时长：${sleepData.avgSleepHours}小时
- 平均卧床时长：${sleepData.avgBedHours}小时
- 睡眠效率：${sleepData.sleepEfficiency}%
- 社会时差：${sleepData.socialJetlagMin || '未知'}分钟
- 睡眠负债：${sleepData.sleepDebtHours}小时
- 就寝时间变异性：${sleepData.bedtimeVariabilityMin || '未知'}分钟
- 起床时间变异性：${sleepData.waketimeVariabilityMin || '未知'}分钟

最近记录：
${sleepData.records.map(r => `${r.date}: ${r.sleepStart || '--'} - ${r.sleepEnd || '--'}, ${r.duration}小时`).join('\n')}

用户问题：${userMessage}`

    return new Promise((resolve, reject) => {
      wx.request({
        url: model.endpoint,
        method: 'POST',
        header: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        data: {
          model: model.id,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: dataPrompt }
          ],
          temperature: 0.7,
          max_tokens: 2000
        },
        success: (res) => {
          if (res.statusCode === 200 && res.data.choices && res.data.choices[0]) {
            resolve(res.data.choices[0].message.content)
          } else {
            reject(new Error(res.data.error?.message || '请求失败'))
          }
        },
        fail: (err) => {
          reject(new Error(err.errMsg || '网络错误'))
        }
      })
    })
  },

  /**
   * 输入框内容变化
   */
  onInput(e) {
    this.setData({
      inputValue: e.detail.value
    })
  },

  /**
   * 发送消息
   */
  sendMessage() {
    const { inputValue, isLoading } = this.data
    
    if (!inputValue || inputValue.trim() === '' || isLoading) return
    
    const message = inputValue.trim()
    this.setData({ inputValue: '' })
    
    // 用户输入的消息统一走纯聊天模式
    // 数据分析通过快捷按钮触发
    this.sendChatMessage(message)
  },

  /**
   * 发送纯聊天消息（无睡眠数据时）
   */
  async sendChatMessage(userMessage) {
    if (this.data.isLoading) return
    
    const apiKey = wx.getStorageSync('aiHubMix_apiKey')
    if (!apiKey) {
      wx.showToast({
        title: '请先配置 API Key',
        icon: 'none'
      })
      return
    }
    
    // 添加用户消息
    const userMsgId = Date.now()
    const messages = [...this.data.messages, {
      id: userMsgId,
      role: 'user',
      content: userMessage
    }, {
      id: userMsgId + 1,
      role: 'loading'
    }]
    
    this.setData({
      messages,
      isLoading: true,
      scrollToMessage: `msg-${userMsgId + 1}`
    })
    
    try {
      const { selectedModelIndex, modelList } = this.data
      const model = modelList[selectedModelIndex]
      
      const systemPrompt = `你是一个专业的睡眠健康顾问，遵循CBT-I（认知行为治疗-失眠症）原则，提供非医疗性质的睡眠建议。

你可以回答关于睡眠的各种问题，包括但不限于：
- 睡眠卫生和健康习惯
- 失眠原因和改善方法
- 睡眠周期和睡眠阶段
- 作息时间调整
- 睡眠环境优化
- 放松技巧和呼吸练习
- CBT-I（认知行为治疗-失眠症）相关知识

请用友好、专业的语气回答，提供实用的建议。如果用户询问的问题超出睡眠健康范畴，请礼貌地引导回睡眠相关话题。`

      const response = await new Promise((resolve, reject) => {
        wx.request({
          url: model.endpoint,
          method: 'POST',
          header: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          data: {
            model: model.id,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userMessage }
            ],
            temperature: 0.7,
            max_tokens: 1500
          },
          success: (res) => {
            if (res.statusCode === 200 && res.data.choices && res.data.choices[0]) {
              resolve(res.data.choices[0].message.content)
            } else {
              reject(new Error(res.data.error?.message || '请求失败'))
            }
          },
          fail: (err) => {
            reject(new Error(err.errMsg || '网络错误'))
          }
        })
      })
      
      // 移除 loading，添加 AI 响应
      const newMessages = this.data.messages.filter(m => m.role !== 'loading')
      newMessages.push({
        id: Date.now(),
        role: 'assistant',
        content: response
      })
      
      this.setData({
        messages: newMessages,
        isLoading: false,
        scrollToMessage: `msg-${Date.now()}`
      })
      
    } catch (error) {
      console.error('AI 请求失败：', error)
      
      const newMessages = this.data.messages.filter(m => m.role !== 'loading')
      newMessages.push({
        id: Date.now(),
        role: 'assistant',
        content: `抱歉，请求失败：${error.message || '网络错误，请稍后重试'}`
      })
      
      this.setData({
        messages: newMessages,
        isLoading: false
      })
    }
  },

  /**
   * 分享分析结果
   */
  shareAnalysis(e) {
    const index = e.currentTarget.dataset.index
    const message = this.data.messages[index]
    
    if (message && message.analysisData) {
      // 跳转到海报生成页面
      wx.navigateTo({
        url: `/pages/poster/poster?data=${encodeURIComponent(JSON.stringify(message.analysisData))}`
      })
    }
  },

  /**
   * 格式化日期
   */
  formatDate(date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
})

