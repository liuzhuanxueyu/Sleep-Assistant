// 简化版图表组件 - 使用CSS实现
Component({
  properties: {
    data: {
      type: Array,
      value: []
    },
    type: {
      type: String,
      value: 'line' // line, bar, pie
    },
    maxValue: {
      type: Number,
      value: 10
    }
  },
  data: {
    chartData: [],
    yLabels: []
  },
  observers: {
    'data': function(data) {
      this.processData(data)
    },
    'maxValue': function(maxValue) {
      this.processData(this.properties.data)
    }
  },
  attached() {
    this.processData(this.properties.data)
  },
  methods: {
    processData(data) {
      if (!data || data.length === 0) {
        this.setData({ chartData: [], yLabels: [] })
        return
      }
      
      const maxValue = this.properties.maxValue || Math.max(...data.map(item => item.duration || 0), 10)
      const chartHeight = 350 // 图表区域高度（rpx，减去padding和标签）
      
      const processed = data.map((item, index) => {
        const duration = item.duration || 0
        const percentage = maxValue > 0 ? (duration / maxValue) * 100 : 0
        const heightRpx = (percentage / 100) * chartHeight
        
        // 计算连接线的起点和终点位置（用于折线图）
        let lineData = null
        if (index < data.length - 1 && this.properties.type === 'line') {
          const nextItem = data[index + 1]
          const nextDuration = nextItem.duration || 0
          const nextPercentage = maxValue > 0 ? (nextDuration / maxValue) * 100 : 0
          
          // 计算当前点和下一个点的位置
          const currentX = (index / (data.length - 1 || 1)) * 100
          const currentY = percentage
          const nextX = ((index + 1) / (data.length - 1 || 1)) * 100
          const nextY = nextPercentage
          
          // 计算距离和角度（使用百分比单位）
          const deltaX = nextX - currentX
          const deltaY = nextY - currentY
          // 距离需要转换为相对于容器宽度的百分比
          // 由于容器宽度是100%，我们需要考虑实际的图表宽度
          const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY)
          const angle = Math.atan2(deltaY, deltaX) * (180 / Math.PI)
          
          lineData = {
            distance: distance + '%', // 距离作为百分比
            angle: angle,
            startX: currentX,
            startY: currentY,
            endX: nextX,
            endY: nextY
          }
        }
        
        return {
          ...item,
          percentage: Math.min(percentage, 100),
          height: percentage + '%',
          heightRpx: Math.max(heightRpx, 8), // 最小高度8rpx
          lineData: lineData
        }
      })
      
      // 调试：如果是柱状图，输出百分比值
      if (this.properties.type === 'bar') {
        console.log('柱状图数据:', processed.map(item => ({
          date: item.dateLabel,
          duration: item.duration,
          percentage: item.percentage,
          heightRpx: item.heightRpx
        })))
      }
      
      // 生成Y轴标签
      const yLabels = []
      for (let i = 5; i >= 0; i--) {
        const value = maxValue - (maxValue / 5) * i
        yLabels.push(value.toFixed(1) + 'h')
      }
      
      // 饼图数据特殊处理
      if (this.properties.type === 'pie') {
        // 饼图数据格式：[{label, value, color}]
        // 使用CSS clip-path绘制饼图，确保从中心开始
        const pieData = []
        let currentAngle = -90 // 从顶部开始，-90度
        const radius = 50 // 半径百分比（相对于容器）
        
        data.forEach(item => {
          const value = item.value || 0
          const angle = (value / 100) * 360 // 转换为角度
          const startAngle = currentAngle
          const endAngle = currentAngle + angle
          
          // 计算扇形终点的坐标（相对于圆心的百分比）
          const startRad = (startAngle * Math.PI) / 180
          const endRad = (endAngle * Math.PI) / 180
          
          // 终点坐标（相对于圆心的百分比，50%是圆心）
          const endX = 50 + radius * Math.cos(endRad)
          const endY = 50 - radius * Math.sin(endRad) // 注意Y轴方向
          
          pieData.push({
            label: item.label,
            value: item.value,
            color: item.color,
            startAngle: startAngle,
            angle: angle,
            endX: endX,
            endY: endY
          })
          
          currentAngle += angle
        })
        
        this.setData({ chartData: pieData })
        return
      }
      
      this.setData({ 
        chartData: processed,
        yLabels: yLabels
      })
    }
  }
})

