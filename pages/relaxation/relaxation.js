// pages/relaxation/relaxation.js
Page({
  data: {
    type: '',
    title: '',
    subtitle: '',
    duration: 0,
    currentStep: 0,
    isPlaying: false,
    isPaused: false,
    timer: null,
    countdown: 0,
    countdownText: '',
    progress: 0,
    
    // 不同类型的放松训练内容
    routines: {
      breathing: {
        title: '4-7-8 呼吸法',
        subtitle: '快速入眠的经典方法',
        duration: 300, // 5分钟
        cycles: 8,
        steps: [
          { action: '准备', duration: 5, instruction: '找一个舒适的姿势，放松身体', icon: '🧘' },
          { action: '吸气', duration: 4, instruction: '用鼻子缓慢吸气，数4秒', icon: '🌬️', phase: 'inhale' },
          { action: '屏息', duration: 7, instruction: '屏住呼吸，数7秒', icon: '⏸️', phase: 'hold' },
          { action: '呼气', duration: 8, instruction: '用嘴巴缓慢呼气，数8秒', icon: '💨', phase: 'exhale' }
        ]
      },
      muscle: {
        title: '渐进式肌肉放松',
        subtitle: '缓解身体紧张',
        duration: 600, // 10分钟
        steps: [
          { action: '脚趾', duration: 30, instruction: '绷紧脚趾5秒，然后完全放松', icon: '🦶', bodyPart: 'feet' },
          { action: '小腿', duration: 30, instruction: '绷紧小腿肌肉5秒，然后放松', icon: '🦵', bodyPart: 'calves' },
          { action: '大腿', duration: 30, instruction: '绷紧大腿肌肉5秒，然后放松', icon: '🦵', bodyPart: 'thighs' },
          { action: '腹部', duration: 30, instruction: '收紧腹部5秒，然后放松', icon: '💪', bodyPart: 'abs' },
          { action: '胸部', duration: 30, instruction: '深吸气绷紧胸部5秒，然后放松', icon: '🫁', bodyPart: 'chest' },
          { action: '手臂', duration: 30, instruction: '握拳绷紧手臂5秒，然后放松', icon: '💪', bodyPart: 'arms' },
          { action: '肩膀', duration: 30, instruction: '耸肩绷紧5秒，然后放松', icon: '🙆', bodyPart: 'shoulders' },
          { action: '面部', duration: 30, instruction: '皱眉绷紧面部5秒，然后放松', icon: '😤', bodyPart: 'face' },
          { action: '全身', duration: 60, instruction: '感受全身的放松，保持呼吸均匀', icon: '🧘', bodyPart: 'full' }
        ]
      },
      meditation: {
        title: '正念冥想',
        subtitle: '平静思绪',
        duration: 600, // 10分钟
        steps: [
          { action: '准备', duration: 30, instruction: '闭上眼睛，找一个舒适的姿势', icon: '🧘' },
          { action: '呼吸觉察', duration: 120, instruction: '专注于你的呼吸，感受空气的流动', icon: '🌬️' },
          { action: '身体扫描', duration: 120, instruction: '从头到脚，逐渐放松每一个部位', icon: '✨' },
          { action: '思绪观察', duration: 120, instruction: '观察你的思绪，不做评判，让它们自然流过', icon: '💭' },
          { action: '宁静场景', duration: 180, instruction: '想象一个宁静的场景，如海滩或森林', icon: '🏝️' },
          { action: '结束', duration: 30, instruction: '慢慢睁开眼睛，感受此刻的平静', icon: '🌟' }
        ]
      },
      story: {
        title: '睡眠故事',
        subtitle: '温和引导入睡',
        duration: 900, // 15分钟
        steps: [
          { action: '开始', duration: 60, instruction: '找一个舒适的姿势，闭上眼睛...', icon: '🌙' },
          { action: '场景描述', duration: 180, instruction: '想象你走在一片宁静的森林小径上，周围是高大的树木，阳光透过树叶洒下斑驳的光影...', icon: '🌲' },
          { action: '感官体验', duration: 180, instruction: '你能听到远处溪水潺潺的声音，感受微风轻抚你的脸庞，空气中弥漫着青草和花香...', icon: '🌸' },
          { action: '深入放松', duration: 240, instruction: '你来到一片开阔的草地，躺下来望着蓝天白云，感觉身体越来越轻，越来越放松...', icon: '☁️' },
          { action: '安然入睡', duration: 240, instruction: '温暖的阳光包围着你，你感到无比安全和平静，慢慢地，你进入了甜美的梦乡...', icon: '💤' }
        ]
      }
    }
  },

  onLoad(options) {
    const type = options.type || 'breathing'
    const routine = this.data.routines[type]
    
    if (routine) {
      this.setData({
        type,
        title: routine.title,
        subtitle: routine.subtitle,
        duration: routine.duration,
        countdown: routine.duration,
        countdownText: this.formatTime(routine.duration)
      })
    }
  },

  onUnload() {
    this.stopTimer()
  },

  /**
   * 开始/暂停练习
   */
  togglePlay() {
    if (this.data.isPlaying) {
      this.pauseExercise()
    } else {
      this.startExercise()
    }
  },

  /**
   * 开始练习
   */
  startExercise() {
    const routine = this.data.routines[this.data.type]
    if (!routine) return

    this.setData({
      isPlaying: true,
      isPaused: false,
      currentStep: this.data.currentStep || 0
    })

    // 震动提示开始
    wx.vibrateShort({ type: 'light' })

    this.runStep()
  },

  /**
   * 执行当前步骤
   */
  runStep() {
    const routine = this.data.routines[this.data.type]
    const steps = routine.steps
    const currentStep = this.data.currentStep

    if (currentStep >= steps.length) {
      // 如果是呼吸训练，循环执行
      if (this.data.type === 'breathing' && routine.cycles) {
        const completedCycles = Math.floor(currentStep / (steps.length - 1))
        if (completedCycles < routine.cycles) {
          this.setData({ currentStep: 1 }) // 跳过准备步骤
          this.runStep()
          return
        }
      }
      this.completeExercise()
      return
    }

    const step = steps[currentStep]
    let stepCountdown = step.duration

    this.setData({
      countdown: stepCountdown,
      countdownText: this.formatTime(stepCountdown)
    })

    // 震动提示切换步骤
    if (currentStep > 0) {
      wx.vibrateShort({ type: 'medium' })
    }

    const timer = setInterval(() => {
      if (!this.data.isPlaying || this.data.isPaused) {
        clearInterval(timer)
        return
      }

      stepCountdown--
      const totalProgress = this.calculateProgress()

      this.setData({
        countdown: stepCountdown,
        countdownText: this.formatTime(stepCountdown),
        progress: totalProgress
      })

      if (stepCountdown <= 0) {
        clearInterval(timer)
        this.setData({
          currentStep: currentStep + 1
        })
        this.runStep()
      }
    }, 1000)

    this.setData({ timer })
  },

  /**
   * 计算总进度
   */
  calculateProgress() {
    const routine = this.data.routines[this.data.type]
    const steps = routine.steps
    let totalTime = 0
    let elapsedTime = 0

    steps.forEach((step, index) => {
      totalTime += step.duration
      if (index < this.data.currentStep) {
        elapsedTime += step.duration
      } else if (index === this.data.currentStep) {
        elapsedTime += step.duration - this.data.countdown
      }
    })

    // 如果是呼吸训练，考虑循环
    if (this.data.type === 'breathing' && routine.cycles) {
      totalTime = routine.duration
      const completedCycles = Math.floor(this.data.currentStep / (steps.length - 1))
      const cycleTime = steps.slice(1).reduce((a, s) => a + s.duration, 0)
      elapsedTime = completedCycles * cycleTime + elapsedTime
    }

    return Math.min(100, Math.round((elapsedTime / totalTime) * 100))
  },

  /**
   * 暂停练习
   */
  pauseExercise() {
    this.stopTimer()
    this.setData({
      isPlaying: false,
      isPaused: true
    })
  },

  /**
   * 停止计时器
   */
  stopTimer() {
    if (this.data.timer) {
      clearInterval(this.data.timer)
      this.setData({ timer: null })
    }
  },

  /**
   * 重置练习
   */
  resetExercise() {
    this.stopTimer()
    const routine = this.data.routines[this.data.type]
    
    this.setData({
      isPlaying: false,
      isPaused: false,
      currentStep: 0,
      countdown: routine.duration,
      countdownText: this.formatTime(routine.duration),
      progress: 0
    })
  },

  /**
   * 完成练习
   */
  completeExercise() {
    this.stopTimer()
    
    this.setData({
      isPlaying: false,
      isPaused: false,
      progress: 100
    })

    // 震动提示完成
    wx.vibrateShort({ type: 'heavy' })

    wx.showModal({
      title: '练习完成 🎉',
      content: '太棒了！坚持练习有助于改善睡眠质量。',
      showCancel: true,
      cancelText: '再来一次',
      confirmText: '返回',
      success: (res) => {
        if (res.confirm) {
          wx.navigateBack()
        } else {
          this.resetExercise()
        }
      }
    })
  },

  /**
   * 格式化时间
   */
  formatTime(seconds) {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${String(secs).padStart(2, '0')}`
  },

  /**
   * 获取当前步骤
   */
  getCurrentStep() {
    const routine = this.data.routines[this.data.type]
    if (!routine) return null
    
    let stepIndex = this.data.currentStep
    
    // 处理呼吸训练的循环
    if (this.data.type === 'breathing' && stepIndex > 0) {
      stepIndex = ((stepIndex - 1) % (routine.steps.length - 1)) + 1
    }
    
    return routine.steps[stepIndex] || routine.steps[0]
  }
})



