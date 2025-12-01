// pages/recordDetail/recordDetail.js
const db = wx.cloud.database()

Page({
  /**
   * 页面的初始数据
   */
  data: {
    recordId: '',
    record: null,
    loading: false,
    error: '',
    createTimeLabel: ''
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    const id = options.id
    if (!id) {
      wx.showToast({
        title: '记录ID缺失',
        icon: 'none'
      })
      setTimeout(() => {
        wx.navigateBack()
      }, 1500)
      return
    }

    this.setData({
      recordId: id
    })

    this.loadRecord()
  },

  /**
   * 加载记录详情
   */
  async loadRecord() {
    this.setData({
      loading: true,
      error: ''
    })

    try {
      const result = await db.collection('sleep_records').doc(this.data.recordId).get()

      if (!result.data) {
        throw new Error('记录不存在')
      }

      const record = result.data
      const createTime = record.createTime ? new Date(record.createTime) : new Date()
      const createTimeLabel = this.formatDateTime(createTime)

      this.setData({
        record: record,
        createTimeLabel: createTimeLabel,
        loading: false
      })

    } catch (error) {
      console.error('加载记录失败：', error)
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
      this.setData({
        error: '加载记录失败，请重试',
        loading: false
      })
    }
  },

  /**
   * 格式化日期时间
   */
  formatDateTime(date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const hour = String(date.getHours()).padStart(2, '0')
    const minute = String(date.getMinutes()).padStart(2, '0')
    return `${year}-${month}-${day} ${hour}:${minute}`
  },

  /**
   * 编辑记录
   */
  editRecord() {
    wx.navigateTo({
      url: `/pages/addRecord/addRecord?id=${this.data.recordId}`
    })
  },

  /**
   * 删除记录
   */
  deleteRecord() {
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条记录吗？此操作不可恢复',
      confirmColor: '#f44336',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({
            title: '删除中...'
          })

          try {
            await db.collection('sleep_records').doc(this.data.recordId).remove()

            wx.hideLoading()
            wx.showToast({
              title: '删除成功',
              icon: 'success'
            })

            setTimeout(() => {
              wx.navigateBack()
            }, 1500)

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







