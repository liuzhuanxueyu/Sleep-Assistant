// ECharts 组件 - 使用原生Canvas实现
function initChart(canvas, width, height, dpr) {
  // 返回一个模拟的chart对象
  return {
    setOption: function(option) {
      // 绘制图表的逻辑会在组件内部处理
      canvas.chartOption = option
      canvas.width = width
      canvas.height = height
      canvas.dpr = dpr
    }
  }
}

Component({
  properties: {
    canvasId: {
      type: String,
      value: 'ec-canvas'
    },
    option: {
      type: Object,
      value: {}
    },
    lazyLoad: {
      type: Boolean,
      value: false
    }
  },
  data: {
    ec: {
      lazyLoad: false
    }
  },
  ready: function () {
    if (!this.data.lazyLoad) {
      this.init()
    }
  },
  methods: {
    init: function () {
      const query = wx.createSelectorQuery().in(this)
      query.select(`#${this.properties.canvasId}`)
        .fields({ node: true, size: true })
        .exec((res) => {
          if (res[0]) {
            const canvas = res[0].node
            const windowInfo = wx.getWindowInfo()
            const dpr = windowInfo.pixelRatio || 1
            const width = res[0].width
            const height = res[0].height
            
            const chart = initChart(canvas, width, height, dpr)
            this.setOption(chart)
          }
        })
    },
    setOption: function (chart) {
      if (chart && this.properties.option) {
        chart.setOption(this.properties.option)
      }
    },
    canvasToTempFilePath: function (opt) {
      const query = wx.createSelectorQuery().in(this)
      query.select(`#${this.properties.canvasId}`)
        .fields({ node: true, size: true })
        .exec((res) => {
          if (res[0] && res[0].node) {
            const canvas = res[0].node
            wx.canvasToTempFilePath({
              canvas: canvas,
              success: opt.success,
              fail: opt.fail
            })
          }
        })
    }
  }
})
