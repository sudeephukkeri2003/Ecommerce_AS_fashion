const contact = { link: '/contact', label: 'Contact the store', support: true }

export function supportGuide(text, signedIn) {
  const returns = /\b(?:returns?|refunds?|refunded|exchange|money back)\b/i.test(text)
  const cancellation = /\b(?:cancel|cancelling|canceling|cancellation)\b/i.test(text)
  if (returns || cancellation) {
    const guidance = []
    if (cancellation) {
      guidance.push('You can cancel your own order in My Orders while its recorded status is pending or processing. Cancellation does not automatically start a refund.')
    }
    if (returns) {
      guidance.push('Contact the store directly with your order details to discuss return or refund options. The website does not specify eligibility, a return window or a refund timeline.')
    } else {
      guidance.push('If the cancellation option is unavailable, contact the store directly.')
    }
    return { ...contact, text: guidance.join(' '), cancellation: cancellation && signedIn }
  }
  if (/\b(?:notify|restock|back in stock|stock alerts?|notifications?)\b/i.test(text)) return null
  const problem = /\b(?:wrong|damaged|missing|broken|defective|lost|late|delayed|problem|issue|complaint|never arrived|not received|hasn’t arrived|hasn't arrived)\b/i.test(text)
  const help = /\b(?:contact|support|customer care|customer service|human agent|representative|whatsapp|e-?mail|helpline|help desk|speak to someone|talk to someone)\b/i.test(text)
  if (problem || help) {
    return { ...contact, text: problem
      ? 'Please contact the store directly about this issue. Include the product name or order reference when you reach out.'
      : 'For help with a product, order, payment or delivery, contact the store directly.' }
  }
  const tracking = /\b(?:track|status|where|dispatched|shipped|delivered|my order|my parcel|my package|order history)\b/i.test(text)
  if (!tracking && /\b(?:shipping|delivery|deliver|postage|courier|dispatch|shipping charges)\b/i.test(text)) {
    return { ...contact, text: 'Spy Fashions advertises complimentary shipping on orders above ₹999. For other charges or delivery estimates, please contact the store directly.' }
  }
  if (/\b(?:product questions?|questions? about (?:a |this |the )?product|ask about (?:a |this |the )?product|product (?:details|information|enquiry))\b/i.test(text)) {
    return { ...contact, text: 'Contact the store with the product name and your question. You can also sign in to use product enquiries when chat is available.', productHelp: true }
  }
  return null
}
