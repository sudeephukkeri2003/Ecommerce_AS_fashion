import { Link } from 'react-router-dom'

function ContactPage() {
  return (
    <main className="contact-page">
      <div className="catalog-heading">
        <p className="detail-eyebrow">GET IN TOUCH</p>
        <h1>Contact SPY FASHIONS</h1>
        <p>
          Have a question about a product, order, size, or delivery?
          We’re happy to help.
        </p>
      </div>

      <div className="contact-layout">
        <div className="contact-card">
          <h2>Contact Us</h2>

          <div className="contact-item">
            <strong>WhatsApp</strong>
            <p>Chat with us for quick assistance.</p>
            <a
              href="https://wa.me/919380830383"
              target="_blank"
              rel="noreferrer"
            >
              CHAT ON WHATSAPP
            </a>
          </div>

          <div className="contact-item">
            <strong>Email</strong>
            <p>Send us your questions anytime.</p>
            <a href="mailto:sudee032@gmail.com">
               sudee032@gmail.com
            </a>
          </div>

          <div className="contact-item">
            <strong>Store</strong>
            <p>Online Fashion Store — India</p>
          </div>
        </div>

        <div className="contact-card">
          <h2>Need Help?</h2>
          <p>
            You can contact us regarding product availability, sizes,
            orders, payments, and delivery.
          </p>

          <Link className="outline-button" to="/category/all">
            SHOP PRODUCTS
          </Link>
        </div>
      </div>

      <section className="faq-section" aria-labelledby="faq-heading">
        <div className="faq-heading-row">
          <div>
            <p className="detail-eyebrow">HERE TO HELP</p>
            <h2 id="faq-heading">Frequently asked questions</h2>
          </div>
          <span className="faq-count">06 ANSWERS</span>
        </div>
        <div className="faq-list">
          <details className="faq-item">
            <summary><span>01</span> How can I place an order?</summary>
            <p>Choose a product, select an available size and colour, and add it to your bag. Continue to checkout and enter your delivery details to place the order.</p>
          </details>
          <details className="faq-item">
            <summary><span>02</span> How do I find the right size?</summary>
            <p>Open the product page and review the sizes shown there. Product availability can vary, so only selectable sizes are available for that item.</p>
          </details>
          <details className="faq-item">
            <summary><span>03</span> How much does delivery cost?</summary>
            <p>Shipping charges, if applicable, are shown during checkout before you place your order.</p>
          </details>
          <details className="faq-item">
            <summary><span>04</span> Where can I check my order?</summary>
            <p>Sign in with your customer account and open “My orders” from the header to view your order details and current status.</p>
          </details>
          <details className="faq-item">
            <summary><span>05</span> Can I cancel or return an order?</summary>
            <p>Please contact us as soon as possible with your order details. We’ll help you with the available options for that order.</p>
          </details>
          <details className="faq-item">
            <summary><span>06</span> How can I ask about a product?</summary>
            <p>Message us on WhatsApp or email us with the product name and your question. We can help with availability, colours, and other product details.</p>
          </details>
        </div>
      </section>
    </main>
  )
}

export default ContactPage
