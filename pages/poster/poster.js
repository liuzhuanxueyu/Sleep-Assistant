// pages/poster/poster.js
Page({
  data: {
    analysisData: null,
    canvasWidth: 750,
    canvasHeight: 1200,
    posterGenerated: false,
    posterPath: ''
  },

  onLoad(options) {
    if (options.data) {
      try {
        const analysisData = JSON.parse(decodeURIComponent(options.data))
        this.setData({ analysisData })
        
        // 延迟生成海报，等待页面渲染完成
        setTimeout(() => {
          this.generatePoster()
        }, 500)
      } catch (error) {
        console.error('解析数据失败：', error)
        wx.showToast({
          title: '数据解析失败',
          icon: 'none'
        })
      }
    }
  },

  /**
   * 生成海报
   */
  generatePoster() {
    wx.showLoading({
      title: '生成中...',
      mask: true
    })

    const query = wx.createSelectorQuery().in(this)
    query.select('#posterCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res[0]) {
          wx.hideLoading()
          wx.showToast({
            title: '生成失败',
            icon: 'none'
          })
          return
        }

        const canvas = res[0].node
        const ctx = canvas.getContext('2d')
        
        const dpr = wx.getWindowInfo().pixelRatio
        const width = this.data.canvasWidth
        const height = this.data.canvasHeight
        
        canvas.width = width * dpr
        canvas.height = height * dpr
        ctx.scale(dpr, dpr)
        
        this.drawPoster(ctx, width, height)
        
        // 导出图片
        setTimeout(() => {
          wx.canvasToTempFilePath({
            canvas: canvas,
            success: (res) => {
              this.setData({
                posterGenerated: true,
                posterPath: res.tempFilePath
              })
              wx.hideLoading()
            },
            fail: (err) => {
              console.error('导出图片失败：', err)
              wx.hideLoading()
              wx.showToast({
                title: '生成失败',
                icon: 'none'
              })
            }
          })
        }, 100)
      })
  },

  /**
   * 绘制海报
   */
  drawPoster(ctx, width, height) {
    const { analysisData } = this.data
    
    // 绘制背景渐变
    const gradient = ctx.createLinearGradient(0, 0, 0, height)
    gradient.addColorStop(0, '#1a1a2e')
    gradient.addColorStop(0.5, '#16213e')
    gradient.addColorStop(1, '#0f3460')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)
    
    // 绘制装饰圆形
    ctx.globalAlpha = 0.1
    ctx.beginPath()
    ctx.arc(width - 100, 150, 200, 0, Math.PI * 2)
    ctx.fillStyle = '#667eea'
    ctx.fill()
    
    ctx.beginPath()
    ctx.arc(100, height - 200, 150, 0, Math.PI * 2)
    ctx.fillStyle = '#764ba2'
    ctx.fill()
    ctx.globalAlpha = 1
    
    // 绘制标题
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 48px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('睡眠分析报告', width / 2, 80)
    
    // 绘制日期
    const today = new Date()
    const dateStr = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日`
    ctx.font = '24px sans-serif'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
    ctx.fillText(dateStr, width / 2, 120)
    
    // 绘制指标卡片区域
    this.drawMetricsCard(ctx, 40, 160, width - 80, analysisData?.keyMetrics)
    
    // 绘制摘要
    if (analysisData?.summary) {
      this.drawSummaryCard(ctx, 40, 420, width - 80, analysisData.summary)
    }
    
    // 绘制建议
    if (analysisData?.recommendations && analysisData.recommendations.length > 0) {
      this.drawRecommendationsCard(ctx, 40, 620, width - 80, analysisData.recommendations)
    }
    
    // 绘制下周计划
    if (analysisData?.nextWeekPlan) {
      this.drawPlanCard(ctx, 40, 900, width - 80, analysisData.nextWeekPlan)
    }
    
    // 绘制底部
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
    ctx.font = '20px sans-serif'
    ctx.fillText('睡眠助手 · AI 分析生成', width / 2, height - 40)
    
    // 绘制分享文案
    if (analysisData?.shareText) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
      ctx.font = '22px sans-serif'
      const lines = this.wrapText(ctx, analysisData.shareText, width - 100)
      lines.forEach((line, index) => {
        ctx.fillText(line, width / 2, height - 100 + index * 30)
      })
    }
  },

  /**
   * 绘制指标卡片
   */
  drawMetricsCard(ctx, x, y, cardWidth, metrics) {
    // 卡片背景
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'
    this.roundRect(ctx, x, y, cardWidth, 220, 20)
    ctx.fill()
    
    if (!metrics) return
    
    const metricItems = [
      { label: '平均睡眠', value: `${metrics.avgSleepHours || '--'}h`, color: '#667eea' },
      { label: '睡眠效率', value: `${metrics.avgSE || '--'}%`, color: '#11998e' },
      { label: '社会时差', value: `${metrics.socialJetlagMin || '--'}min`, color: '#f5576c' }
    ]
    
    const itemWidth = cardWidth / 3
    
    metricItems.forEach((item, index) => {
      const itemX = x + itemWidth * index + itemWidth / 2
      const itemY = y + 60
      
      // 数值
      ctx.fillStyle = item.color
      ctx.font = 'bold 56px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(item.value, itemX, itemY + 40)
      
      // 标签
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
      ctx.font = '24px sans-serif'
      ctx.fillText(item.label, itemX, itemY + 80)
    })
    
    // 第二行指标
    const secondRow = [
      { label: '睡眠负债', value: `${metrics.sleepDebtHours || '--'}h` },
      { label: '就寝变异', value: `${metrics.variabilityBedMin || '--'}min` }
    ]
    
    secondRow.forEach((item, index) => {
      const itemX = x + (cardWidth / 4) * (index + 1)
      const itemY = y + 160
      
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.font = '28px sans-serif'
      ctx.fillText(item.value, itemX, itemY)
      
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
      ctx.font = '20px sans-serif'
      ctx.fillText(item.label, itemX, itemY + 30)
    })
  },

  /**
   * 绘制摘要卡片
   */
  drawSummaryCard(ctx, x, y, cardWidth, summary) {
    // 卡片背景
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
    this.roundRect(ctx, x, y, cardWidth, 160, 16)
    ctx.fill()
    
    // 标题
    ctx.fillStyle = '#1a1a2e'
    ctx.font = 'bold 28px sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('📝 分析摘要', x + 24, y + 40)
    
    // 内容
    ctx.fillStyle = '#444'
    ctx.font = '24px sans-serif'
    const lines = this.wrapText(ctx, summary, cardWidth - 48)
    lines.slice(0, 4).forEach((line, index) => {
      ctx.fillText(line, x + 24, y + 80 + index * 32)
    })
  },

  /**
   * 绘制建议卡片
   */
  drawRecommendationsCard(ctx, x, y, cardWidth, recommendations) {
    // 卡片背景
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
    this.roundRect(ctx, x, y, cardWidth, 240, 16)
    ctx.fill()
    
    // 标题
    ctx.fillStyle = '#1a1a2e'
    ctx.font = 'bold 28px sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('💡 改善建议', x + 24, y + 40)
    
    // 建议列表
    ctx.fillStyle = '#333'
    ctx.font = '24px sans-serif'
    recommendations.slice(0, 4).forEach((rec, index) => {
      const recY = y + 80 + index * 40
      ctx.fillText(`${index + 1}. ${rec.title}`, x + 24, recY)
    })
  },

  /**
   * 绘制计划卡片
   */
  drawPlanCard(ctx, x, y, cardWidth, plan) {
    // 卡片背景
    const gradient = ctx.createLinearGradient(x, y, x + cardWidth, y)
    gradient.addColorStop(0, '#667eea')
    gradient.addColorStop(1, '#764ba2')
    ctx.fillStyle = gradient
    this.roundRect(ctx, x, y, cardWidth, 160, 16)
    ctx.fill()
    
    // 标题
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 28px sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('📅 下周作息计划', x + 24, y + 40)
    
    // 内容
    ctx.font = '26px sans-serif'
    if (plan.fixedWake) {
      ctx.fillText(`🌅 固定起床：${plan.fixedWake}`, x + 24, y + 85)
    }
    if (plan.bedWindow) {
      ctx.fillText(`🌙 就寝窗口：${plan.bedWindow.start} - ${plan.bedWindow.end}`, x + 24, y + 125)
    }
  },

  /**
   * 绘制圆角矩形
   */
  roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath()
    ctx.moveTo(x + radius, y)
    ctx.lineTo(x + width - radius, y)
    ctx.arcTo(x + width, y, x + width, y + radius, radius)
    ctx.lineTo(x + width, y + height - radius)
    ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius)
    ctx.lineTo(x + radius, y + height)
    ctx.arcTo(x, y + height, x, y + height - radius, radius)
    ctx.lineTo(x, y + radius)
    ctx.arcTo(x, y, x + radius, y, radius)
    ctx.closePath()
  },

  /**
   * 文字换行
   */
  wrapText(ctx, text, maxWidth) {
    const words = text.split('')
    const lines = []
    let currentLine = ''
    
    words.forEach(word => {
      const testLine = currentLine + word
      const metrics = ctx.measureText(testLine)
      
      if (metrics.width > maxWidth && currentLine !== '') {
        lines.push(currentLine)
        currentLine = word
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
   * 保存到相册
   */
  savePoster() {
    if (!this.data.posterPath) {
      wx.showToast({
        title: '请等待海报生成',
        icon: 'none'
      })
      return
    }
    
    wx.saveImageToPhotosAlbum({
      filePath: this.data.posterPath,
      success: () => {
        wx.showToast({
          title: '已保存到相册',
          icon: 'success'
        })
      },
      fail: (err) => {
        if (err.errMsg.includes('auth deny')) {
          wx.showModal({
            title: '授权提示',
            content: '需要授权保存图片到相册',
            confirmText: '去设置',
            success: (res) => {
              if (res.confirm) {
                wx.openSetting()
              }
            }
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

  /**
   * 分享海报
   */
  sharePoster() {
    if (!this.data.posterPath) {
      wx.showToast({
        title: '请等待海报生成',
        icon: 'none'
      })
      return
    }
    
    wx.showShareImageMenu({
      path: this.data.posterPath,
      fail: () => {
        // 如果分享失败，提示保存
        this.savePoster()
      }
    })
  },

  /**
   * 重新生成
   */
  regenerate() {
    this.setData({
      posterGenerated: false,
      posterPath: ''
    })
    this.generatePoster()
  }
})



