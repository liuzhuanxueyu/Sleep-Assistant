// pages/export/export.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    startDate: '',
    endDate: '',
    recordCount: 0,
    dateRangeText: '',
    loading: false
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    // 设置默认日期范围（最近30天）
    const today = new Date()
    const thirtyDaysAgo = new Date(today)
    thirtyDaysAgo.setDate(today.getDate() - 30)

    this.setData({
      startDate: this.formatDate(thirtyDaysAgo),
      endDate: this.formatDate(today)
    })

    this.loadRecordCount()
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
   * 开始日期变化
   */
  onStartDateChange(e) {
    const date = e.detail.value
    this.setData({
      startDate: date
    })
    this.loadRecordCount()
  },

  /**
   * 结束日期变化
   */
  onEndDateChange(e) {
    const date = e.detail.value
    this.setData({
      endDate: date
    })
    this.loadRecordCount()
  },

  /**
   * 重置日期范围
   */
  resetDateRange() {
    // 查询所有记录的最小和最大日期
    this.loadAllRecordsDateRange()
  },

  /**
   * 加载所有记录的日期范围
   */
  async loadAllRecordsDateRange() {
    try {
      const result = await db.collection('sleep_records')
        .orderBy('date', 'asc')
        .limit(1)
        .get()

      if (result.data && result.data.length > 0) {
        const earliestDate = result.data[0].date

        const latestResult = await db.collection('sleep_records')
          .orderBy('date', 'desc')
          .limit(1)
          .get()

        const latestDate = latestResult.data && latestResult.data.length > 0 
          ? latestResult.data[0].date 
          : this.formatDate(new Date())

        this.setData({
          startDate: earliestDate,
          endDate: latestDate
        })

        this.loadRecordCount()
      } else {
        const today = this.formatDate(new Date())
        this.setData({
          startDate: today,
          endDate: today
        })
        this.loadRecordCount()
      }
    } catch (error) {
      console.error('加载日期范围失败：', error)
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
    }
  },

  /**
   * 加载记录数量
   */
  async loadRecordCount() {
    const { startDate, endDate } = this.data

    if (!startDate || !endDate) {
      this.setData({
        recordCount: 0,
        dateRangeText: ''
      })
      return
    }

    try {
      const result = await db.collection('sleep_records')
        .where({
          date: db.command.gte(startDate).and(db.command.lte(endDate))
        })
        .count()

      const dateRangeText = `${startDate} 至 ${endDate}`

      this.setData({
        recordCount: result.total || 0,
        dateRangeText: dateRangeText
      })

    } catch (error) {
      console.error('加载记录数量失败：', error)
      this.setData({
        recordCount: 0,
        dateRangeText: ''
      })
    }
  },

  /**
   * 导出数据
   */
  async exportData() {
    const { startDate, endDate, recordCount } = this.data

    if (recordCount === 0) {
      wx.showToast({
        title: '没有可导出的数据',
        icon: 'none'
      })
      return
    }

    wx.showLoading({
      title: '导出中...',
      mask: true
    })

    this.setData({
      loading: true
    })

    try {
      // 查询数据
      const result = await db.collection('sleep_records')
        .where({
          date: db.command.gte(startDate).and(db.command.lte(endDate))
        })
        .orderBy('date', 'desc')
        .get()

      const records = result.data || []

      if (records.length === 0) {
        wx.hideLoading()
        wx.showToast({
          title: '没有可导出的数据',
          icon: 'none'
        })
        this.setData({
          loading: false
        })
        return
      }

      // 生成 CSV 内容
      const csvRows = []
      // CSV 表头
      csvRows.push('日期,入睡时间,起床时间,睡眠时长(小时),备注,创建时间')

      // 数据行
      records.forEach(record => {
        const date = record.date || ''
        const sleepStart = record.sleepStart || ''
        const sleepEnd = record.sleepEnd || ''
        const duration = record.duration || 0
        const remark = (record.remark || '').replace(/,/g, '，').replace(/"/g, '""') // 处理 CSV 特殊字符
        const createTime = record.createTime 
          ? new Date(record.createTime).toLocaleString('zh-CN') 
          : ''

        csvRows.push(`"${date}","${sleepStart}","${sleepEnd}","${duration}","${remark}","${createTime}"`)
      })

      const csvContent = csvRows.join('\n')

      // 生成文件名
      const now = new Date()
      const fileName = `sleep_records_${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}.csv`

      // 保存文件（使用文件系统 API）
      const filePath = `${wx.env.USER_DATA_PATH}/${fileName}`

      const fs = wx.getFileSystemManager()
      fs.writeFileSync(filePath, csvContent, 'utf8')

      wx.hideLoading()
      this.setData({
        loading: false
      })

      // 打开文件预览
      wx.openDocument({
        filePath: filePath,
        fileType: 'csv',
        success: () => {
          wx.showToast({
            title: '导出成功',
            icon: 'success'
          })
        },
        fail: (err) => {
          console.error('打开文件失败：', err)
          // 如果打开失败，尝试复制到剪贴板
          wx.setClipboardData({
            data: csvContent,
            success: () => {
              wx.showToast({
                title: '数据已复制到剪贴板',
                icon: 'success'
              })
            }
          })
        }
      })

    } catch (error) {
      console.error('导出数据失败：', error)
      wx.hideLoading()
      this.setData({
        loading: false
      })
      wx.showToast({
        title: '导出失败，请重试',
        icon: 'none'
      })
    }
  }
})






