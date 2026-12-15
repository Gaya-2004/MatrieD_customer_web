import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import Home from './pages/Home'
import Agent from './pages/Agent'
import DineIn from './pages/DineIn'
import TakeAway from './pages/TakeAway'
import Invoice from './pages/Invoice'

import Payment from './pages/Payment'
import OrderSuccess from './pages/OrderSuccess'
import PaymentFailed from './pages/PaymentFailed'

import TakeAwayPayment from './pages/TakeAwayPayment'
import TakeAwayOrderSuccess from './pages/TakeAwayOrderSuccess'
import Checkout from './pages/Checkout'
import Addresses from './pages/delivery/Addresses'
import AddAddress from './pages/delivery/AddAddress'
import DeliveryMenu from './pages/delivery/DeliveryMenu'
import DeliveryCheckout from './pages/delivery/DeliveryCheckout'
import DeliveryPayment from './pages/delivery/DeliveryPayment'
import DeliverySuccess from './pages/delivery/DeliverySuccess'
import DeliveryTracking from './pages/delivery/DeliveryTracking'
import DeliveryCompleted from './pages/delivery/DeliveryCompleted'
import BulkCatering from './pages/catering/BulkCatering'
import CateringEventDetails from './pages/catering/CateringEventDetails'
import CateringChoosePackage from './pages/catering/CateringChoosePackage'
import CateringCustomiseMenu from './pages/catering/CateringCustomiseMenu'
import CateringAddExtras from './pages/catering/CateringAddExtras'
import CateringReviewQuote from './pages/catering/CateringReviewQuote'
import CateringAdvancePayment from './pages/catering/CateringAdvancePayment'
import CateringOrderSuccess from './pages/catering/CateringOrderSuccess'
import CateringOrderDetails from './pages/catering/CateringOrderDetails'
import CateringBalancePayment from './pages/catering/CateringBalancePayment'
import { CartProvider } from './context/CartContext'
import { VoiceAgentProvider } from './context/VoiceAgentContext'
import AIAssistantOverlay from './components/AIAssistantOverlay'
import ActiveOrderGuard from './components/ActiveOrderGuard'
import ActiveOrderBanner from './components/ActiveOrderBanner'
import { setWebAgentNavigator } from './utils/webAgentActionDispatcher'
import { useVapiStore } from './store/useVapiStore'

function ActiveOrderRedirector() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setWebAgentNavigator(navigate);
    useVapiStore.getState().notifyRouteChanged(location.pathname);
  }, [navigate, location.pathname]);

  useEffect(() => {
    const activeOrderId = localStorage.getItem('active_order_id');
    const activeOrderType = localStorage.getItem('active_order_type');
    const tableNumber = localStorage.getItem('active_table_number') || '06';

    if (activeOrderId) {
      const isSuccessPage =
        location.pathname === '/order-success' ||
        location.pathname === '/takeaway-order-success' ||
        location.pathname.startsWith('/delivery-success') ||
        location.pathname.startsWith('/delivery-tracking') ||
        location.pathname.startsWith('/delivery-completed');
      if (!isSuccessPage) {
        if (activeOrderType === 'delivery') {
          navigate('/delivery-tracking', { replace: true, state: { orderId: activeOrderId } });
        } else if (activeOrderType === 'takeaway') {
          navigate('/takeaway-order-success', { replace: true, state: { autoTrack: true, orderId: activeOrderId } });
        } else {
          navigate('/order-success', { replace: true, state: { autoTrack: true, orderId: activeOrderId, tableNumber } });
        }
      }
    }
  }, [location.pathname, navigate]);

  return null;
}

function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <VoiceAgentProvider>
        <CartProvider>
          <ActiveOrderRedirector />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/home" element={<Home />} />
            <Route path="/agent" element={<Agent />} />
            <Route path="/dine-in" element={<DineIn />} />
            <Route path="/take-away" element={<TakeAway />} />
            <Route path="/invoice" element={<Invoice />} />
          <Route path="/checkout" element={<ActiveOrderGuard><Checkout isTakeaway={false} /></ActiveOrderGuard>} />
          <Route path="/payment" element={<ActiveOrderGuard><Payment /></ActiveOrderGuard>} />
          <Route path="/order-success" element={<OrderSuccess />} />
          <Route path="/payment-failed" element={<PaymentFailed />} />

          <Route path="/takeaway-checkout" element={<ActiveOrderGuard><Checkout isTakeaway={true} /></ActiveOrderGuard>} />
          <Route path="/takeaway-payment" element={<ActiveOrderGuard><TakeAwayPayment /></ActiveOrderGuard>} />
          <Route path="/takeaway-order-success" element={<TakeAwayOrderSuccess />} />

          {/* Delivery Workflow */}
          <Route path="/addresses" element={<Addresses />} />
          <Route path="/addresses/new" element={<AddAddress />} />
          <Route path="/delivery" element={<DeliveryMenu />} />
          <Route path="/delivery-checkout" element={<ActiveOrderGuard><DeliveryCheckout /></ActiveOrderGuard>} />
          <Route path="/delivery-payment" element={<ActiveOrderGuard><DeliveryPayment /></ActiveOrderGuard>} />
          <Route path="/delivery-success" element={<DeliverySuccess />} />
          <Route path="/delivery-tracking" element={<DeliveryTracking />} />
          <Route path="/delivery-completed" element={<DeliveryCompleted />} />

          {/* Catering Workflow */}
          <Route path="/catering" element={<BulkCatering />} />
          <Route path="/bulk-catering" element={<BulkCatering />} />
          <Route path="/catering/event-details" element={<CateringEventDetails />} />
          <Route path="/catering/choose-package" element={<CateringChoosePackage />} />
          <Route path="/catering/customise-menu" element={<CateringCustomiseMenu />} />
          <Route path="/catering/add-extras" element={<CateringAddExtras />} />
          <Route path="/catering/review-quote" element={<CateringReviewQuote />} />
          <Route path="/catering/advance-payment" element={<CateringAdvancePayment />} />
          <Route path="/catering/order-success" element={<CateringOrderSuccess />} />
          <Route path="/catering/order-details/:orderId" element={<CateringOrderDetails />} />
          <Route path="/catering/balance-payment/:orderId" element={<CateringBalancePayment />} />
        </Routes>
        <ActiveOrderBanner />
        <AIAssistantOverlay />
        </CartProvider>
      </VoiceAgentProvider>
    </Router>
  )
}


export default App

