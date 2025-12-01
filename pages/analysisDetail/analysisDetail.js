// pages/analysisDetail/analysisDetail.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    chartData: [],
    averageDuration: null,
    totalDuration: null,
    recordDays: 0,
    reportDate: '',
    loading: false,
    qualityData: [],          // 睡眠质量数据 [{label, value, color}]
    healthSuggestion: '',      // 健康建议
    maxDuration: 10,          // 图表最大显示值
    pieChartData: []           // 饼图数据
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    this.setReportDate()
    this.loadChartData()
  },

  /**

  /**
   * 设置报告日期
   */
  setReportDate() {
    const today = new Date()
    const sevenDaysAgo = new Date(today)
    sevenDaysAgo.setDate(today.getDate() - 6)
    
    const startStr = this.formatDateLabel(sevenDaysAgo)
    const endStr = this.formatDateLabel(today)
    this.setData({
      reportDate: `${startStr} 至 ${endStr}`
    })
  },

  /**
   * 加载最近 7 天的睡眠数据
   */
  async loadChartData() {
    this.setData({
      loading: true
    })

    try {
      const today = new Date()
      const sevenDaysAgo = new Date(today)
      sevenDaysAgo.setDate(today.getDate() - 6)

      const startDate = this.formatDate(sevenDaysAgo)
      const endDate = this.formatDate(today)

      const result = await db.collection('sleep_records')
        .where({
          date: db.command.gte(startDate).and(db.command.lte(endDate))
        })
        .orderBy('date', 'desc')
        .get()

      const dataMap = new Map()
      
      result.data.forEach(record => {
        const date = record.date
        if (!dataMap.has(date)) {
          dataMap.set(date, {
            date: date,
            durations: []
          })
        }
        dataMap.get(date).durations.push(record.duration)
      })

      const processedData = []
      const weekDays = ['日', '一', '二', '三', '四', '五', '六']
      
      for (let i = 6; i >= 0; i--) {
        const date = new Date(sevenDaysAgo)
        date.setDate(sevenDaysAgo.getDate() + i)
        const dateStr = this.formatDate(date)
        
        if (dataMap.has(dateStr)) {
          const dayData = dataMap.get(dateStr)
          const avgDuration = dayData.durations.reduce((a, b) => a + b, 0) / dayData.durations.length
          processedData.push({
            date: dateStr,
            dateLabel: this.formatDateLabel(date),
            weekDay: `周${weekDays[date.getDay()]}`,
            duration: parseFloat(avgDuration.toFixed(1))
          })
        } else {
          processedData.push({
            date: dateStr,
            dateLabel: this.formatDateLabel(date),
            weekDay: `周${weekDays[date.getDay()]}`,
            duration: 0
          })
        }
      }

      // 计算统计数据
      const validData = processedData.filter(item => item.duration > 0)
      const total = validData.reduce((sum, item) => sum + item.duration, 0)
      const average = validData.length > 0 ? total / validData.length : 0

      // 计算最大显示值
      const durations = processedData.map(item => item.duration)
      const maxDur = Math.max(...durations, 10)

      this.setData({
        chartData: processedData,
        averageDuration: parseFloat(average.toFixed(1)),
        totalDuration: parseFloat(total.toFixed(1)),
        recordDays: validData.length,
        loading: false,
        maxDuration: Math.ceil(maxDur) + 1
      })

      // 计算质量数据和饼图数据
      this.calculateQualityData(processedData)
      this.generateHealthSuggestion()
      
      // 延迟绘制完整报告图（用于保存/分享）
      // 不再需要提前绘制，在保存/分享时实时绘制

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
   * 格式化日期为 YYYY-MM-DD
   */
  formatDate(date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  /**
   * 格式化日期标签（MM-DD）
   */
  formatDateLabel(date) {
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${month}-${day}`
  },

  /**
   * 计算睡眠质量数据（用于饼图）
   */
  calculateQualityData(chartData) {
    const validData = chartData.filter(item => item.duration > 0)
    if (validData.length === 0) {
      this.setData({
        qualityData: []
      })
      return
    }

    let badCount = 0
    let goodCount = 0
    let excellentCount = 0

    validData.forEach(item => {
      if (item.duration < 6) {
        badCount++
      } else if (item.duration >= 6 && item.duration <= 8) {
        goodCount++
      } else {
        excellentCount++
      }
    })

    const total = validData.length
    const qualityData = []

    if (badCount > 0) {
      qualityData.push({
        label: '不足',
        value: Math.round((badCount / total) * 100),
        color: '#f44336'
      })
    }
    if (goodCount > 0) {
      qualityData.push({
        label: '良好',
        value: Math.round((goodCount / total) * 100),
        color: '#4CAF50'
      })
    }
    if (excellentCount > 0) {
      qualityData.push({
        label: '优秀',
        value: Math.round((excellentCount / total) * 100),
        color: '#4A90E2'
      })
    }

    this.setData({
      qualityData: qualityData,
      pieChartData: qualityData  // 直接使用qualityData，组件内部会处理
    })
  },

  /**
   * 生成健康建议
   */
  generateHealthSuggestion() {
    const avg = this.data.averageDuration
    if (!avg) {
      this.setData({
        healthSuggestion: ''
      })
      return
    }

    let suggestion = ''
    if (avg < 6) {
      suggestion = '您的平均睡眠时长不足，建议调整作息时间，保证每天至少6-8小时的睡眠。'
    } else if (avg >= 6 && avg <= 8) {
      suggestion = '您的睡眠时长良好，建议保持7-8小时规律睡眠，有助于提高睡眠质量。'
    } else {
      suggestion = '您的睡眠时长充足，如感到疲劳，建议关注睡眠质量而非时长。'
    }

    this.setData({
      healthSuggestion: suggestion
    })
  },

  /**
   * 绘制完整报告图（用于保存和分享）
   */
  drawFullReport() {
    const ctx = wx.createCanvasContext('fullReportChart')
    const data = this.data.chartData
    if (data.length === 0) return

    const width = 750
    const height = 1400  // 增加高度以确保完整显示
    const padding = 60
    const chartWidth = width - padding * 2
    const chartHeight = 500

    // 背景
    ctx.setFillStyle('#ffffff')
    ctx.fillRect(0, 0, width, height)

    // 标题区域
    ctx.setFillStyle('#4A90E2')
    ctx.fillRect(0, 0, width, 150)
    
    ctx.setFillStyle('#ffffff')
    ctx.setFontSize(36)
    const titleText = '睡眠报告'
    ctx.fillText(titleText, width / 2 - 60, 60)
    
    ctx.setFontSize(24)
    const dateText = this.data.reportDate || ''
    ctx.fillText(dateText, width / 2 - 80, 100)

    // 统计数据
    let yPos = 180
    ctx.setFillStyle('#333333')
    ctx.setFontSize(28)
    
    ctx.fillText(`平均时长: ${this.data.averageDuration || 0} 小时`, padding, yPos)
    yPos += 40
    ctx.fillText(`总时长: ${this.data.totalDuration || 0} 小时`, padding, yPos)
    yPos += 40
    ctx.fillText(`记录天数: ${this.data.recordDays} 天`, padding, yPos)

    // 绘制图表
    yPos = 320
    const chartY = yPos
    
    const durations = data.map(item => item.duration)
    const maxDuration = Math.max(...durations, 10)

    // 网格线
    ctx.setStrokeStyle('#e8f4fd')
    ctx.setLineWidth(1)
    for (let i = 0; i <= 5; i++) {
      const y = chartY + padding + (chartHeight / 5) * i
      ctx.beginPath()
      ctx.moveTo(padding, y)
      ctx.lineTo(width - padding, y)
      ctx.stroke()
    }

    // 折线
    if (data.some(item => item.duration > 0)) {
      ctx.setStrokeStyle('#4A90E2')
      ctx.setLineWidth(4)
      ctx.beginPath()

      data.forEach((item, index) => {
        const x = padding + (chartWidth / (data.length - 1)) * index
        const y = chartY + padding + chartHeight - (item.duration / maxDuration) * chartHeight
        
        if (index === 0) {
          ctx.moveTo(x, y)
        } else {
          ctx.lineTo(x, y)
        }
      })
      ctx.stroke()

      // 数据点
      ctx.setFillStyle('#4A90E2')
      data.forEach((item, index) => {
        if (item.duration > 0) {
          const x = padding + (chartWidth / (data.length - 1)) * index
          const y = chartY + padding + chartHeight - (item.duration / maxDuration) * chartHeight
          
          ctx.beginPath()
          ctx.arc(x, y, 6, 0, 2 * Math.PI)
          ctx.fill()
        }
      })

      // Y轴标签
      ctx.setFillStyle('#666')
      ctx.setFontSize(20)
      for (let i = 0; i <= 5; i++) {
        const value = maxDuration - (maxDuration / 5) * i
        const y = chartY + padding + (chartHeight / 5) * i + 6
        ctx.fillText(value.toFixed(1) + 'h', 15, y)
      }

      // X轴标签 - 确保所有日期都显示
      ctx.setFillStyle('#666')
      ctx.setFontSize(20)
      data.forEach((item, index) => {
        const x = padding + (chartWidth / (data.length - 1)) * index
        const label = item.dateLabel || ''
        // 确保标签居中显示
        const labelWidth = ctx.measureText(label).width || 40
        ctx.fillText(label, x - labelWidth / 2, chartY + chartHeight + padding + 20)
      })

      // 添加X轴标题
      ctx.setFillStyle('#999')
      ctx.setFontSize(18)
      ctx.fillText('日期', width / 2 - 15, chartY + chartHeight + padding + 50)
    }

    // 健康建议
    if (this.data.healthSuggestion) {
      const suggestionY = chartY + chartHeight + padding + 80
      ctx.setFillStyle('#333333')
      ctx.setFontSize(28)
      ctx.fillText('健康建议:', padding, suggestionY)
      
      ctx.setFillStyle('#666666')
      ctx.setFontSize(24)
      const lines = this.wrapText(ctx, this.data.healthSuggestion, width - padding * 2, 24)
      lines.forEach((line, index) => {
        ctx.fillText(line, padding, suggestionY + 40 + index * 35)
      })
    }

    // 底部版权信息
    ctx.setFillStyle('#999')
    ctx.setFontSize(18)
    ctx.fillText('睡眠助手 - 关注您的睡眠健康', width / 2 - 120, height - 30)

    ctx.draw()
  },

  /**
   * 文本换行处理
   */
  wrapText(ctx, text, maxWidth, fontSize) {
    ctx.setFontSize(fontSize)
    const words = text.split('')
    const lines = []
    let currentLine = ''

    words.forEach(char => {
      const testLine = currentLine + char
      const metrics = ctx.measureText(testLine)
      const testWidth = metrics.width

      if (testWidth > maxWidth && currentLine !== '') {
        lines.push(currentLine)
        currentLine = char
      } else {
        currentLine = testLine
      }
    })

    if (currentLine) {
      lines.push(currentLine)
    }

    return lines
  },

  /**
   * 保存报告为图片
   */
  saveReport() {
    wx.showLoading({
      title: '生成报告中...',
      mask: true
    })

    // 延迟执行，确保页面渲染完成
    setTimeout(() => {
      const query = wx.createSelectorQuery().in(this)
      query.select('#fullReportChart').fields({ node: true, size: true }).exec((res) => {
        if (res[0] && res[0].node) {
          const canvas = res[0].node
          const ctx = canvas.getContext('2d')
          const windowInfo = wx.getWindowInfo()
          const dpr = windowInfo.pixelRatio || 1
          
          canvas.width = res[0].width * dpr
          canvas.height = res[0].height * dpr
          ctx.scale(dpr, dpr)

          // 绘制报告内容
          this.drawReportToCanvas(ctx, res[0].width, res[0].height)

          // 导出图片
          setTimeout(() => {
            wx.canvasToTempFilePath({
              canvas: canvas,
              success: (res) => {
                wx.hideLoading()
                wx.saveImageToPhotosAlbum({
                  filePath: res.tempFilePath,
                  success: () => {
                    wx.showToast({
                      title: '已保存到相册',
                      icon: 'success'
                    })
                  },
                  fail: (err) => {
                    if (err.errMsg.includes('auth deny')) {
                      wx.showModal({
                        title: '需要授权',
                        content: '保存图片需要访问相册权限',
                        showCancel: false
                      })
                    } else {
                      wx.showToast({
                        title: '保存失败',
                        icon: 'none'
                      })
                    }
                  }
                })
              },
              fail: () => {
                wx.hideLoading()
                wx.showToast({
                  title: '生成失败',
                  icon: 'none'
                })
              }
            })
          }, 500)
        } else {
          wx.hideLoading()
          wx.showToast({
            title: '生成失败，请重试',
            icon: 'none'
          })
        }
      })
    }, 500)
  },

  /**
   * 分享报告
   */
  shareReport() {
    wx.showLoading({
      title: '生成报告中...',
      mask: true
    })

    // 延迟执行，确保页面渲染完成
    setTimeout(() => {
      const query = wx.createSelectorQuery().in(this)
      query.select('#fullReportChart').fields({ node: true, size: true }).exec((res) => {
        if (res[0] && res[0].node) {
          const canvas = res[0].node
          const ctx = canvas.getContext('2d')
          const windowInfo = wx.getWindowInfo()
          const dpr = windowInfo.pixelRatio || 1
          
          canvas.width = res[0].width * dpr
          canvas.height = res[0].height * dpr
          ctx.scale(dpr, dpr)

          // 绘制报告内容
          this.drawReportToCanvas(ctx, res[0].width, res[0].height)

          // 导出图片
          setTimeout(() => {
            wx.canvasToTempFilePath({
              canvas: canvas,
              success: (res) => {
                wx.hideLoading()
                wx.showShareImageMenu({
                  path: res.tempFilePath,
                  success: () => {
                    wx.showToast({
                      title: '分享成功',
                      icon: 'success'
                    })
                  },
                  fail: () => {
                    wx.showToast({
                      title: '分享失败',
                      icon: 'none'
                    })
                  }
                })
              },
              fail: () => {
                wx.hideLoading()
                wx.showToast({
                  title: '生成失败',
                  icon: 'none'
                })
              }
            })
          }, 500)
        } else {
          wx.hideLoading()
          wx.showToast({
            title: '生成失败，请重试',
            icon: 'none'
          })
        }
      })
    }, 500)
  },

  /**
   * 绘制报告到Canvas
   */
  drawReportToCanvas(ctx, width, height) {
    const data = this.data.chartData
    if (data.length === 0) return

    const padding = 60
    const chartWidth = width - padding * 2
    const chartHeight = 500

    // 背景
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)

    // 标题区域
    ctx.fillStyle = '#4A90E2'
    ctx.fillRect(0, 0, width, 150)
    
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 36px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('睡眠报告', width / 2, 60)
    
    ctx.font = '24px sans-serif'
    const dateText = this.data.reportDate || ''
    ctx.fillText(dateText, width / 2, 100)

    // 统计数据
    let yPos = 180
    ctx.fillStyle = '#333333'
    ctx.font = '28px sans-serif'
    ctx.textAlign = 'left'
    
    ctx.fillText(`平均时长: ${this.data.averageDuration || 0} 小时`, padding, yPos)
    yPos += 40
    ctx.fillText(`总时长: ${this.data.totalDuration || 0} 小时`, padding, yPos)
    yPos += 40
    ctx.fillText(`记录天数: ${this.data.recordDays} 天`, padding, yPos)

    // 绘制图表
    yPos = 320
    const chartY = yPos
    
    const durations = data.map(item => item.duration)
    const maxDuration = Math.max(...durations, 10)

    // 网格线
    ctx.strokeStyle = '#e8f4fd'
    ctx.lineWidth = 1
    for (let i = 0; i <= 5; i++) {
      const y = chartY + padding + (chartHeight / 5) * i
      ctx.beginPath()
      ctx.moveTo(padding, y)
      ctx.lineTo(width - padding, y)
      ctx.stroke()
    }

    // 折线
    if (data.some(item => item.duration > 0)) {
      ctx.strokeStyle = '#4A90E2'
      ctx.lineWidth = 4
      ctx.beginPath()

      data.forEach((item, index) => {
        const x = padding + (chartWidth / (data.length - 1 || 1)) * index
        const y = chartY + padding + chartHeight - (item.duration / maxDuration) * chartHeight
        
        if (index === 0) {
          ctx.moveTo(x, y)
        } else {
          ctx.lineTo(x, y)
        }
      })
      ctx.stroke()

      // 数据点
      ctx.fillStyle = '#4A90E2'
      data.forEach((item, index) => {
        if (item.duration > 0) {
          const x = padding + (chartWidth / (data.length - 1 || 1)) * index
          const y = chartY + padding + chartHeight - (item.duration / maxDuration) * chartHeight
          
          ctx.beginPath()
          ctx.arc(x, y, 6, 0, 2 * Math.PI)
          ctx.fill()
        }
      })

      // Y轴标签
      ctx.fillStyle = '#666'
      ctx.font = '20px sans-serif'
      for (let i = 0; i <= 5; i++) {
        const value = maxDuration - (maxDuration / 5) * i
        const y = chartY + padding + (chartHeight / 5) * i + 6
        ctx.fillText(value.toFixed(1) + 'h', 15, y)
      }

      // X轴标签
      ctx.fillStyle = '#666'
      ctx.font = '20px sans-serif'
      ctx.textAlign = 'center'
      data.forEach((item, index) => {
        const x = padding + (chartWidth / (data.length - 1 || 1)) * index
        const label = item.dateLabel || ''
        ctx.fillText(label, x, chartY + chartHeight + padding + 20)
      })
    }

    // 健康建议
    if (this.data.healthSuggestion) {
      ctx.fillStyle = '#666'
      ctx.font = '26px sans-serif'
      ctx.textAlign = 'left'
      const suggestionY = chartY + chartHeight + padding + 80
      const lines = this.wrapText(ctx, this.data.healthSuggestion, width - padding * 2)
      lines.forEach((line, index) => {
        ctx.fillText(line, padding, suggestionY + index * 35)
      })
    }

    // 底部版权信息
    ctx.fillStyle = '#999'
    ctx.font = '18px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('睡眠助手 - 关注您的睡眠健康', width / 2, height - 30)
  },

  /**
   * 文字换行处理
   */
  wrapText(ctx, text, maxWidth) {
    const words = text.split('')
    const lines = []
    let currentLine = ''

    words.forEach(char => {
      const testLine = currentLine + char
      const metrics = ctx.measureText(testLine)
      if (metrics.width > maxWidth && currentLine !== '') {
        lines.push(currentLine)
        currentLine = char
      } else {
        currentLine = testLine
      }
    })

    if (currentLine) {
      lines.push(currentLine)
    }

    return lines
  },
})



