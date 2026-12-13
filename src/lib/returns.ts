export type ReturnState = "REQUESTED" | "APPROVED" | "REJECTED" | "REFUNDED";

/**
 * İade durumu: ödeme iade edildiyse REFUNDED; aksi halde returnStatus;
 * eski kayıtlarda (returnStatus yok) RETURN_REQUESTED siparişi REQUESTED sayılır.
 */
export function deriveReturnState(order: {
  status: string;
  paymentStatus: string;
  returnStatus: string | null;
}): ReturnState {
  if (order.paymentStatus === "REFUNDED") return "REFUNDED";
  if (
    order.returnStatus === "APPROVED" ||
    order.returnStatus === "REJECTED" ||
    order.returnStatus === "REQUESTED"
  ) {
    return order.returnStatus;
  }
  return "REQUESTED";
}
