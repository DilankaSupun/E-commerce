import { useState } from 'react';
import { Link } from 'react-router-dom';

function CustomerView() {
  // Phase 1: Product & Cart
  const [cartItemAdded, setCartItemAdded] = useState(false);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState(null);

  // Phase 2: Checkout
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);
  const [orderId, setOrderId] = useState(null);

  // Phase 3: Payment Modal
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [paymentNode, setPaymentNode] = useState(null);

  const handleAddToCart = async () => {
    setCartLoading(true);
    setCartError(null);
    try {
      const response = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: "headphone_1", quantity: 1 })
      });

      if (!response.ok) {
        if (response.status === 429) {
          throw new Error('Rate limit exceeded. Too many people are adding items right now! Please wait a moment.');
        }
        throw new Error('Failed to add item. System Offline.');
      }
      
      setCartItemAdded(true);
    } catch (err) {
      setCartError(err.message || 'Network error.');
    } finally {
      setCartLoading(false);
    }
  };

  const handleCheckout = async () => {
    setCheckoutLoading(true);
    setCheckoutError(null);
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: "headphone_1", quantity: 1, cart_id: "cart_123" })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        if (response.status === 503) {
           throw new Error('Checkout Unavailable: Circuit Breaker tripped due to backend latency. Try again later.');
        }
        throw new Error(errData.error || errData.message || 'Order Service Offline. Checkout Failed.');
      }

      const data = await response.json();
      setOrderId(data.order_id || 'ORD-999');
      setIsPaymentModalOpen(true);
    } catch (err) {
      setCheckoutError(err.message || 'Network error. Could not connect to checkout service.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handlePayment = async () => {
    setPaymentLoading(true);
    setPaymentError(null);
    setPaymentSuccess(false);
    try {
      const response = await fetch('/api/pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId, amount: 299.99, card: "0000-0000-0000-0000" })
      });

      // Strict Error Handling per requirements
      if (!response.ok) {
        throw new Error("Payment Gateway Offline");
      }

      const data = await response.json();
      setPaymentNode(data.instance_id || 'unknown');
      setPaymentSuccess(true);
    } catch (err) {
      setPaymentError(err.message || 'Payment System Offline');
      setPaymentSuccess(false);
    } finally {
      setPaymentLoading(false);
    }
  };

  const resetFlow = () => {
    setCartItemAdded(false);
    setOrderId(null);
    setIsPaymentModalOpen(false);
    setPaymentSuccess(false);
    setPaymentNode(null);
    setCartError(null);
    setCheckoutError(null);
    setPaymentError(null);
  };

  return (
    <div className="checkout-container wide">
      <div className="header">
        <h1>TechGadget Pro</h1>
        <p>E-Commerce Customer Journey</p>
      </div>

      <div className="split-layout">
        {/* Pane 1: Product Page */}
        <div className="pane">
          <h3>1. Product Page</h3>
          <div className="product-details" style={{ margin: 0 }}>
            <div className="product-info">
              <h4 style={{ margin: '0 0 0.5rem 0' }}>Premium Noise-Cancelling Headphones</h4>
              <p>In Stock</p>
            </div>
            <div className="product-price">$299.99</div>
          </div>
          
          {cartError && <div className="message-card error" style={{ margin: 0 }}>⚠️ {cartError}</div>}

          {!cartItemAdded ? (
            <button className="checkout-btn" onClick={handleAddToCart} disabled={cartLoading} style={{ marginTop: 'auto' }}>
              {cartLoading ? 'Processing...' : 'Add to Cart'}
            </button>
          ) : (
            <div className="message-card success" style={{ marginTop: 'auto', justifyContent: 'center' }}>
              ✅ Added to Cart
            </div>
          )}
        </div>

        {/* Pane 2: Cart Summary */}
        <div className="pane">
          <h3>2. Cart Summary</h3>
          {cartItemAdded ? (
            <>
              <div className="product-details" style={{ flexDirection: 'column', alignItems: 'flex-start', margin: 0 }}>
                <p>1x Premium Headphones: $299.99</p>
                <p style={{ marginTop: '0.5rem', fontWeight: 'bold' }}>Total: $299.99</p>
              </div>

              {checkoutError && <div className="message-card error" style={{ margin: 0 }}>❌ {checkoutError}</div>}

              <button className="checkout-btn" onClick={handleCheckout} disabled={checkoutLoading} style={{ marginTop: 'auto' }}>
                {checkoutLoading ? 'Processing...' : 'Proceed to Checkout'}
              </button>
            </>
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
              Your cart is empty.
            </div>
          )}
        </div>
      </div>

      <div style={{ marginTop: '1rem', textAlign: 'center' }}>
        <Link to="/operator" className="subtle-link">Switch to Operator View</Link>
      </div>

      {/* Phase 3: Payment Modal Overlay */}
      {isPaymentModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="header" style={{ marginBottom: '-1rem' }}>
              <h2>Secure Payment Gateway</h2>
            </div>
            
            {!paymentSuccess ? (
              <>
                <p style={{ margin: 0 }}>Order ID: {orderId}</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <input type="text" placeholder="Card Number (Dummy)" disabled style={{ width: '100%', padding: '0.75rem', borderRadius: '6px', border: '1px solid #334155', background: '#0f172a', color: '#fff' }} value="4111 1111 1111 1111" />
                  <div style={{ display: 'flex', gap: '0.75rem', width: '100%' }}>
                     <input type="text" placeholder="MM/YY" disabled style={{ width: '50%', padding: '0.75rem', borderRadius: '6px', border: '1px solid #334155', background: '#0f172a', color: '#fff' }} value="12/25" />
                     <input type="text" placeholder="CVV" disabled style={{ width: '50%', padding: '0.75rem', borderRadius: '6px', border: '1px solid #334155', background: '#0f172a', color: '#fff' }} value="123" />
                  </div>
                </div>

                {paymentError && <div className="message-card error" style={{ margin: 0 }}>💥 {paymentError}</div>}

                <div className="button-group">
                  <button className="checkout-btn" onClick={handlePayment} disabled={paymentLoading} style={{ background: 'var(--accent-color, #10b981)' }}>
                    {paymentLoading ? 'Processing...' : 'Pay $299.99 Now'}
                  </button>
                  <button className="checkout-btn" onClick={() => setIsPaymentModalOpen(false)} disabled={paymentLoading} style={{ background: 'transparent', border: '1px solid #334155', color: '#fff' }}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="message-card success" style={{ flexDirection: 'column', alignItems: 'flex-start', padding: '1.5rem' }}>
                  <h3 style={{ margin: '0 0 1rem 0', color: '#fff' }}>✅ Payment Successful!</h3>
                  <p style={{ margin: '0 0 0.5rem 0' }}>Your order ({orderId}) is confirmed.</p>
                  <p style={{ margin: 0, fontSize: '0.9em', opacity: 0.8 }}>Processed by Node: {paymentNode}</p>
                </div>
                <button className="checkout-btn" onClick={resetFlow}>
                  Close & Shop Again
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default CustomerView;
