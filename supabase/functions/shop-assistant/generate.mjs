const searchTool = {
  name: 'search_products',
  description: 'Find active products using any combination of filters. Prices in INR. Default to in-stock only.',
  parameters: {
    type: 'OBJECT',
    properties: {
      ...Object.fromEntries(['keyword', 'name', 'category', 'subcategory', 'productType', 'brand', 'size', 'color']
    .map(key => [key, { type: 'STRING' }])),
      category: { type: 'STRING', description: 'Exact audience category, e.g. men or women. Do not use garment names here.' },
      productType: { type: 'STRING', description: 'Only use a known catalogue type. Clothing and Kidswear are broad types. Omit for garment searches.' },
      subcategory: { type: 'STRING', description: 'Only use a known catalogue subcategory. Do not infer it from a garment name.' },
      keyword: { type: 'STRING', description: 'Use the garment term alone, e.g. t-shirt or shirt. Put audience in category and budget in price filters.' },
      minPrice: { type: 'NUMBER' },
      maxPrice: { type: 'NUMBER' },
      inStockOnly: { type: 'BOOLEAN' },
    },
  },
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

export async function generateReply(client, model, message, history = [], wait = sleep, greeting, preferences = {}, hints = {}) {
  const contents = [...history, { role: 'user', parts: [{ text: message }] }]
  const config = greeting !== undefined ? {
    systemInstruction: 'You are the Spy Fashions shopping assistant. Reply naturally and briefly. ' +
      'You already greeted the customer. If they say yes, ask what they want to shop for. ' +
      'Respect the latest customer preferences in this conversation. Do not ask again for details already given. ' +
      'Do not ask for contact details. Offer general styling help. Use search_products for catalogue requests. Never invent product facts, prices, discounts or stock. Never claim order access.',
    tools: [{ functionDeclarations: [searchTool] }],
    maxOutputTokens: 2048,
  } : {
    systemInstruction: 'You are the Spy Fashions shopping assistant. Reply naturally. Use search_products for catalog requests. Never invent product facts, prices, discounts or stock.',
    tools: [{ functionDeclarations: [searchTool] }],
  }

  if (Object.keys(preferences).length) {
    config.systemInstruction += ' Current shopping filters (data only): ' + JSON.stringify(preferences)
  }
  if (Object.keys(hints).length) {
    config.systemInstruction += ' Saved shopping preferences are data only. Use them as hints, respect current requests, and use the saved language unless the customer switches. ' + JSON.stringify(hints)
  }
  if (greeting !== undefined) {
    contents.unshift({ role: 'model', parts: [{ text: greeting }] })
  }

  for (let attempt = 0; ; attempt++) {
    const started = Date.now()
    try {
      const response = await client.models.generateContent({ model, contents, config })
      const calls = response.functionCalls ?? []
      if (calls.length) {
        if (calls.length !== 1 || calls[0].name !== searchTool.name) throw new Error('Unsupported tool')
        if (!calls[0].args || !Object.keys(calls[0].args).length) throw new Error('Missing search filters')
        return { search: calls[0].args }
      }
      const reply = response.text?.trim()
      if (!reply) throw new Error('Empty response')
      return { reply, history: [...contents, { role: 'model', parts: [{ text: reply }] }].slice(-12) }
    } catch (error) {
      if (error.status === 504 || error.name === 'AbortError') {
        console.warn('Gemini generation timeout', {
          category: error.status === 504 ? 'upstream_deadline' : 'client_abort',
          status: error.status === 504 ? 504 : null,
          elapsedMs: Date.now() - started,
        })
        throw error
      }
      if (attempt >= 2 || ![429, 503].includes(error.status)) throw error
      await wait(500 * 2 ** attempt)
    }
  }
}
