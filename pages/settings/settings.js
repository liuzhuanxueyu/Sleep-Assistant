// pages/settings/settings.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    userInfo: {}
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    // 获取用户信息
    const storedUserInfo = wx.getStorageSync('userInfo')
    if (storedUserInfo) {
      this.setData({
        userInfo: storedUserInfo
      })
    }
  },

  /**
   * 导出数据
   */
  exportData() {
    wx.navigateTo({
      url: '/pages/export/export'
    })
  },

  /**
   * 生成报告
   */
  generateReport() {
    wx.navigateTo({
      url: '/pages/analysisDetail/analysisDetail'
    })
  },

  /**
   * 清空所有数据
   */
  clearData() {
    wx.showModal({
      title: '确认清空',
      content: '确定要清空所有睡眠记录吗？此操作不可恢复！',
      confirmColor: '#f44336',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({
            title: '清空中...',
            mask: true
          })

          try {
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

            // 批量删除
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

          } catch (error) {
            console.error('清空数据失败：', error)
            wx.hideLoading()
            wx.showToast({
              title: '清空失败，请重试',
              icon: 'none'
            })
          }
        }
      }
    })
  },

  /**
   * 导出数据为 CSV
   */
  async exportData() {
    wx.showLoading({
      title: '准备中...'
    })

    try {
      const result = await db.collection('sleep_records')
        .orderBy('date', 'desc')
        .get()

      const records = result.data || []

      if (records.length === 0) {
        wx.hideLoading()
        wx.showToast({
          title: '暂无数据可导出',
          icon: 'none'
        })
        return
      }

      // 生成 CSV 内容
      let csvContent = '日期,入睡时间,起床时间,睡眠时长(小时),备注,创建时间\n'
      
      records.forEach(record => {
        const date = record.date || ''
        const sleepStart = record.sleepStart || ''
        const sleepEnd = record.sleepEnd || ''
        const duration = record.duration || 0
        const remark = (record.remark || '').replace(/,/g, '，') // 替换逗号
        const createTime = record.createTime ? new Date(record.createTime).toLocaleString('zh-CN') : ''
        
        csvContent += `${date},${sleepStart},${sleepEnd},${duration},"${remark}",${createTime}\n`
      })

      // 复制到剪贴板
      wx.setClipboardData({
        data: csvContent,
        success: () => {
          wx.hideLoading()
          wx.showToast({
            title: '数据已复制到剪贴板',
            icon: 'success',
            duration: 2000
          })
        },
        fail: () => {
          wx.hideLoading()
          wx.showToast({
            title: '复制失败',
            icon: 'none'
          })
        }
      })

    } catch (error) {
      console.error('导出数据失败：', error)
      wx.hideLoading()
      wx.showToast({
        title: '导出失败，请重试',
        icon: 'none'
      })
    }
  }
})



