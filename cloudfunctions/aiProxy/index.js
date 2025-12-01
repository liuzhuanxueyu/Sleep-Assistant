// 云函数入口文件
const cloud = require('wx-server-sdk')
const https = require('https')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

// AI 模型配置
const MODEL_CONFIG = {
  'deepseek-chat': {
    endpoint: 'aihubmix.com',
    path: '/v1/chat/completions'
  },
  'gpt-4o-mini': {
    endpoint: 'aihubmix.com',
    path: '/v1/chat/completions'
  },
  'qwen-turbo': {
    endpoint: 'aihubmix.com',
    path: '/v1/chat/completions'
  }
}

// 系统提示词
const SYSTEM_PROMPT = `你是一个专业的睡眠健康顾问，遵循CBT-I（认知行为治疗-失眠症）原则，提供非医疗性质的睡眠建议。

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
- 建议要具体、可执行、可量化
- 回复必须是纯JSON格式，不要包含其他文字`

/**
 * 调用 AI API
 */
function callAiApi(apiKey, model, messages) {
  return new Promise((resolve, reject) => {
    const config = MODEL_CONFIG[model] || MODEL_CONFIG['deepseek-chat']
    
    const requestData = JSON.stringify({
      model: model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...messages
      ],
      temperature: 0.7,
      max_tokens: 2000
    })
    
    const options = {
      hostname: config.endpoint,
      port: 443,
      path: config.path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Length': Buffer.byteLength(requestData)
      },
      timeout: 60000
    }
    
    const req = https.request(options, (res) => {
      let data = ''
      
      res.on('data', (chunk) => {
        data += chunk
      })
      
      res.on('end', () => {
        try {
          const response = JSON.parse(data)
          
          if (response.error) {
            reject(new Error(response.error.message || 'API 请求失败'))
            return
          }
          
          if (response.choices && response.choices[0]) {
            resolve(response.choices[0].message.content)
          } else {
            reject(new Error('无效的 API 响应'))
          }
        } catch (e) {
          reject(new Error('解析响应失败'))
        }
      })
    })
    
    req.on('error', (e) => {
      reject(new Error(`网络错误: ${e.message}`))
    })
    
    req.on('timeout', () => {
      req.destroy()
      reject(new Error('请求超时'))
    })
    
    req.write(requestData)
    req.end()
  })
}

/**
 * 格式化睡眠数据为提示词
 */
function formatSleepDataPrompt(sleepData, userMessage) {
  return `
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
${sleepData.records.map(r => `${r.date}: ${r.sleepStart || '--'} - ${r.sleepEnd || '--'}, ${r.duration}小时${r.tags && r.tags.length > 0 ? ', 标签: ' + r.tags.join(', ') : ''}`).join('\n')}

用户问题：${userMessage}`
}

// 云函数入口
exports.main = async (event, context) => {
  const { apiKey, model, sleepData, userMessage, messages } = event
  
  // 参数验证
  if (!apiKey) {
    return {
      success: false,
      error: '请提供 API Key'
    }
  }
  
  try {
    let aiMessages = []
    
    if (messages && messages.length > 0) {
      // 对话模式
      aiMessages = messages
    } else if (sleepData && userMessage) {
      // 分析模式
      const prompt = formatSleepDataPrompt(sleepData, userMessage)
      aiMessages = [{ role: 'user', content: prompt }]
    } else {
      return {
        success: false,
        error: '请提供睡眠数据或对话消息'
      }
    }
    
    const response = await callAiApi(apiKey, model || 'deepseek-chat', aiMessages)
    
    // 尝试解析 JSON 响应
    let analysisData = null
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        analysisData = JSON.parse(jsonMatch[0])
      }
    } catch (e) {
      // JSON 解析失败，返回原始文本
    }
    
    return {
      success: true,
      response: response,
      analysisData: analysisData
    }
    
  } catch (error) {
    console.error('AI 请求失败：', error)
    return {
      success: false,
      error: error.message || '请求失败'
    }
  }
}



