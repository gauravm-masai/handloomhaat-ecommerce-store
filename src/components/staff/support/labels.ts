export const STATUS = { QUEUED: "Queued", IN_PROGRESS: "In progress", WAITING_CUSTOMER: "Waiting for customer", RESOLVED: "Resolved", CLOSED: "Closed" } as const;
export const PRIORITY = { HIGH: "High", NORMAL: "Normal" } as const;
export const CATEGORY = { GENERAL: "General", PRODUCT: "Product", DELIVERY: "Delivery", RETURN: "Return", PAYMENT: "Payment", SAFETY: "Safety", LEGAL: "Legal" } as const;
/** "PENDING_REVIEW" → "Pending review". */
export const words = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ");
export const STAGE = { PLACED: "Placed", BEING_MADE: "Being made", READY: "Ready", PACKING: "Packing", PACKED: "Packed", SHIPPED: "Shipped", DELIVERED: "Delivered", CANCELLED: "Cancelled" } as const;
export const METHOD = { UPI: "UPI", CARD: "Card", NET_BANKING: "Net banking" } as const;
