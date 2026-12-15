export const DELIVERY_STATUS = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  PREPARING: 'PREPARING',
  READY: 'READY',
  RIDER_SEARCHING: 'RIDER_SEARCHING',
  RIDER_ASSIGNED: 'RIDER_ASSIGNED',
  RIDER_GOING_TO_RESTAURANT: 'RIDER_GOING_TO_RESTAURANT',
  RIDER_ARRIVED_AT_RESTAURANT: 'RIDER_ARRIVED_AT_RESTAURANT',
  PICKED_UP: 'PICKED_UP',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  RIDER_ARRIVED: 'RIDER_ARRIVED',
  DELIVERED: 'DELIVERED',
  DELIVERY_FAILED: 'DELIVERY_FAILED',
  CANCELLED: 'CANCELLED',
};

export const ASSIGNMENT_STATUS = {
  PENDING: 'PENDING',
  ASSIGNED: 'ASSIGNED',
  ACCEPTED: 'ACCEPTED',
  GOING_TO_RESTAURANT: 'GOING_TO_RESTAURANT',
  ARRIVED_AT_RESTAURANT: 'ARRIVED_AT_RESTAURANT',
  PICKED_UP: 'PICKED_UP',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  ARRIVED_AT_CUSTOMER: 'ARRIVED_AT_CUSTOMER',
  DELIVERED: 'DELIVERED',
  REJECTED: 'REJECTED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
};

export const DELIVERY_STATUS_LABELS = {
  [DELIVERY_STATUS.PENDING]: 'Order Received',
  [DELIVERY_STATUS.CONFIRMED]: 'Order Received',
  [DELIVERY_STATUS.PREPARING]: 'Preparing Your Order',
  [DELIVERY_STATUS.READY]: 'Ready for Pickup',
  [DELIVERY_STATUS.RIDER_SEARCHING]: 'Finding Your Rider...',
  [DELIVERY_STATUS.RIDER_ASSIGNED]: 'Rider Assigned',
  [DELIVERY_STATUS.RIDER_GOING_TO_RESTAURANT]: 'Rider Heading to Restaurant',
  [DELIVERY_STATUS.RIDER_ARRIVED_AT_RESTAURANT]: 'Rider at Restaurant',
  [DELIVERY_STATUS.PICKED_UP]: 'Out for Delivery',
  [DELIVERY_STATUS.OUT_FOR_DELIVERY]: 'Out for Delivery',
  [DELIVERY_STATUS.RIDER_ARRIVED]: 'Rider Has Arrived',
  [DELIVERY_STATUS.DELIVERED]: 'Delivered',
  [DELIVERY_STATUS.DELIVERY_FAILED]: 'Delivery Issue',
  [DELIVERY_STATUS.CANCELLED]: 'Order Cancelled',
};

export const ASSIGNMENT_STATUS_LABELS = {
  [ASSIGNMENT_STATUS.ASSIGNED]: 'Rider has been assigned',
  [ASSIGNMENT_STATUS.ACCEPTED]: 'Rider accepted your delivery',
  [ASSIGNMENT_STATUS.GOING_TO_RESTAURANT]: 'Rider heading to restaurant',
  [ASSIGNMENT_STATUS.ARRIVED_AT_RESTAURANT]: 'Rider at restaurant',
  [ASSIGNMENT_STATUS.PICKED_UP]: 'Order picked up',
  [ASSIGNMENT_STATUS.ARRIVED_AT_CUSTOMER]: 'Rider has arrived',
  [ASSIGNMENT_STATUS.DELIVERED]: 'Delivered',
};

export function isLiveTrackingStatus(status) {
  if (!status) return false;
  return [
    DELIVERY_STATUS.PICKED_UP,
    DELIVERY_STATUS.OUT_FOR_DELIVERY,
    DELIVERY_STATUS.RIDER_ARRIVED,
  ].includes(status.toUpperCase());
}

export function isDeliveredStatus(status) {
  if (!status) return false;
  return status.toUpperCase() === DELIVERY_STATUS.DELIVERED;
}

export function isTerminalStatus(status) {
  if (!status) return false;
  const s = status.toUpperCase();
  return (
    s === DELIVERY_STATUS.DELIVERED ||
    s === DELIVERY_STATUS.DELIVERY_FAILED ||
    s === DELIVERY_STATUS.CANCELLED
  );
}

export function isPrePickupStatus(status) {
  if (!status) return true;
  return !isLiveTrackingStatus(status) && !isDeliveredStatus(status);
}

export function getDeliveryProgressStep(orderStatus, deliveryStatus) {
  const os = (orderStatus || '').toUpperCase();
  const ds = (deliveryStatus || '').toUpperCase();

  let step = 0;
  if (os === 'PREPARING') step = Math.max(step, 1);
  if (os === 'READY' || os === 'SERVED' || os === 'COMPLETED') step = Math.max(step, 2);

  if (ds === DELIVERY_STATUS.PREPARING) step = Math.max(step, 1);
  if (ds === DELIVERY_STATUS.READY) step = Math.max(step, 2);

  if (
    ds === DELIVERY_STATUS.PICKED_UP ||
    ds === DELIVERY_STATUS.OUT_FOR_DELIVERY ||
    ds === DELIVERY_STATUS.RIDER_ARRIVED
  ) {
    step = Math.max(step, 3);
  }
  if (ds === DELIVERY_STATUS.DELIVERED) step = Math.max(step, 4);

  return step;
}

export function getDeliveryContextText(status) {
  if (!status) return 'Your order has been received';
  switch (status.toUpperCase()) {
    case DELIVERY_STATUS.PENDING:
    case DELIVERY_STATUS.CONFIRMED:
      return 'Your order has been received';
    case DELIVERY_STATUS.PREPARING:
      return 'Your order is being prepared';
    case DELIVERY_STATUS.READY:
      return 'Your order is ready for pickup';
    case DELIVERY_STATUS.RIDER_SEARCHING:
      return 'Finding the best rider for you';
    case DELIVERY_STATUS.RIDER_ASSIGNED:
      return 'Your rider has been assigned';
    case DELIVERY_STATUS.RIDER_GOING_TO_RESTAURANT:
      return 'Your rider is heading to the restaurant';
    case DELIVERY_STATUS.RIDER_ARRIVED_AT_RESTAURANT:
      return 'Your rider is at the restaurant';
    case DELIVERY_STATUS.PICKED_UP:
    case DELIVERY_STATUS.OUT_FOR_DELIVERY:
      return 'Your rider is on the way';
    case DELIVERY_STATUS.RIDER_ARRIVED:
      return 'Your rider has arrived';
    case DELIVERY_STATUS.DELIVERED:
      return 'Your order has been delivered';
    case DELIVERY_STATUS.DELIVERY_FAILED:
      return 'There was a delivery issue. Please contact support.';
    case DELIVERY_STATUS.CANCELLED:
      return 'Your order has been cancelled';
    default:
      return 'Your order is in progress';
  }
}

export const DELIVERY_STATUS_PRIORITY = {
  [DELIVERY_STATUS.PENDING]: 0,
  [DELIVERY_STATUS.CONFIRMED]: 1,
  [DELIVERY_STATUS.PREPARING]: 2,
  [DELIVERY_STATUS.READY]: 3,
  [DELIVERY_STATUS.RIDER_SEARCHING]: 4,
  [DELIVERY_STATUS.RIDER_ASSIGNED]: 5,
  [DELIVERY_STATUS.RIDER_GOING_TO_RESTAURANT]: 6,
  [DELIVERY_STATUS.RIDER_ARRIVED_AT_RESTAURANT]: 7,
  [DELIVERY_STATUS.PICKED_UP]: 8,
  [DELIVERY_STATUS.OUT_FOR_DELIVERY]: 9,
  [DELIVERY_STATUS.RIDER_ARRIVED]: 10,
  [DELIVERY_STATUS.DELIVERED]: 11,
  [DELIVERY_STATUS.DELIVERY_FAILED]: 11,
  [DELIVERY_STATUS.CANCELLED]: 11,
};

export function resolveDeliveryStatus(current, incoming) {
  if (!incoming) return current || '';
  if (!current) return incoming.toUpperCase();
  const currPriority = DELIVERY_STATUS_PRIORITY[current.toUpperCase()] ?? -1;
  const incomPriority = DELIVERY_STATUS_PRIORITY[incoming.toUpperCase()] ?? -1;
  return incomPriority >= currPriority ? incoming.toUpperCase() : current.toUpperCase();
}

export function getLabelForStatus(status) {
  if (!status) return 'Order Received';
  return DELIVERY_STATUS_LABELS[status.toUpperCase()] || status;
}

export function getLabelForAssignment(assignmentStatus) {
  if (!assignmentStatus) return '';
  return ASSIGNMENT_STATUS_LABELS[assignmentStatus.toUpperCase()] || assignmentStatus;
}
