import prisma from "~/db.server";

/**
 * Creates a PaymentSession entity with the provided data.
 */
export const createPaymentSession = async (paymentSession) => {
  console.log("🔥 [PAYMENT REPO] Attempting to create payment session:", {
    id: paymentSession.id,
    amount: paymentSession.amount,
    currency: paymentSession.currency,
    shop: paymentSession.shop,
    fullPayload: paymentSession
  });

  const {amount, paymentMethod, customer, clientDetails} = paymentSession;
  
  try {
    const result = await prisma.paymentSession.create({
      data: {
        ...paymentSession,
        amount: parseFloat(amount),
        paymentMethod: JSON.stringify(paymentMethod),
        customer: JSON.stringify(customer),
        clientDetails: JSON.stringify(clientDetails)
      }
    });
    
    console.log("✅ [PAYMENT REPO] Payment session created successfully:", {
      id: result.id,
      amount: result.amount,
      currency: result.currency,
      shop: result.shop,
      status: result.status
    });
    
    return result;
  } catch (error) {
    console.error("❌ [PAYMENT REPO] Failed to create payment session:", {
      error: error.message,
      stack: error.stack,
      paymentSessionData: paymentSession
    });
    throw error;
  }
}

/**
 * Updates the given PaymentSession's status.
 */
export const updatePaymentSessionStatus = async (id, status) => {
  if (!validateStatus(status)) return;
  return await prisma.paymentSession.update({
    where: { id },
    data: { status: status }
  })
}

/**
 * Updates the given PaymentSession's authenticationData.
 * @param { {authenticationFlow: string, chargebackLiability: string, transStatus: string, version: string } | { partnerError: string } } authenticationData 
 * @returns 
 */
export const updatePaymentSessionAuthData = async (id, authenticationData) => {
  return await prisma.paymentSession.update({
    where: { id },
    data: { threeDSecureAuthentication: JSON.stringify(authenticationData) }
  })
}


/**
 * Returns the PaymentSession entity with the provided paymentId.
 */
export const getPaymentSession = async (id) => {
  return await prisma.paymentSession.findUniqueOrThrow({
    where: { id },
    include: { refunds: true, captures: true, void: true }
  })
}

/**
 * Fetches the 25 latest payment sessions along with their relations.
 */
export const getPaymentSessions = async () => {
  console.log("🔍 [PAYMENT REPO] Fetching payment sessions from database...");
  
  try {
    const sessions = await prisma.paymentSession.findMany({
      take: 25,
      include: { refunds: true, captures: true, void: true },
      orderBy: { proposedAt: 'desc' }
    });
    
    console.log("📊 [PAYMENT REPO] Found payment sessions:", {
      count: sessions.length,
      sessions: sessions.map(s => ({
        id: s.id,
        amount: s.amount,
        currency: s.currency,
        status: s.status,
        shop: s.shop,
        proposedAt: s.proposedAt
      }))
    });
    
    return sessions;
  } catch (error) {
    console.error("❌ [PAYMENT REPO] Failed to fetch payment sessions:", error);
    throw error;
  }
}

/**
 * Creates a RefundSession entity with the provided data.
 */
export const createRefundSession = async (refundSession) => {
  const {amount} = refundSession;
  return await prisma.refundSession.create({
    data: {
      ...refundSession,
      amount: parseFloat(amount)
    }
  });
}

/**
 * Updates the given RefundSession's status.
 */
export const updateRefundSessionStatus = async (id, status) => {
  if (!validateStatus(status)) return;
  return await prisma.refundSession.update({
    where: { id },
    data: { status: status }
  })
}

/**
 * Creates a CaptureSession entity with the provided data.
 */
export const createCaptureSession = async (captureSession) => {
  const {amount} = captureSession;
  return await prisma.captureSession.create({
    data: {
      ...captureSession,
      amount: parseFloat(amount)
    }
  });
}

/**
 * Updates the given CaptureSession's status
 */
export const updateCaptureSessionStatus = async (id, status) => {
  if (!validateStatus(status)) return;
  return await prisma.captureSession.update({
    where: { id },
    data: { status: status }
  })
}

/**
 * Creates a VoidSession entity with the provided data.
 */
export const createVoidSession = async (voidSession) => {
  return await prisma.voidSession.create({ data: voidSession });
}

/**
 * Updates the given VoidSession's status
 */
export const updateVoidSessionStatus = async (id, status) => {
  if (!validateStatus(status)) return;
  return await prisma.voidSession.update({
    where: { id },
    data: { status: status }
  })
}

/**
 * Returns the configuration for the provided session.
 */
export const getConfiguration = async (sessionId) => {
  const configuration = await prisma.configuration.findUnique({ where: { sessionId }});
  return configuration;
}

/**
 * Returns the configuration for the session if it exists, create it otherwise.
 */
export const getOrCreateConfiguration = async (sessionId, config) => {
  const configuration = await prisma.configuration.upsert({
    where: { sessionId },
    update: {},
    create: { sessionId, ...config },
  })
  return configuration;
}

export const RESOLVE = "resolve"
export const REJECT = "reject"
export const PENDING = "pending"

const validateStatus = (status) => [RESOLVE, REJECT, PENDING].includes(status);

export const rejectReasons = [
  "PROCESSING_ERROR",
  "RISKY",
  "AUTHENTICATION_FAILED",
  "INCORRECT_NUMBER",
  "INCORRECT_CVC",
  "INCORRECT_ZIP",
  "INCORRECT_ADDRESS",
  "INCORRECT_PIN",
  "INVALID_NUMBER",
  "INVALID_CVC",
  "INVALID_EXPIRY_DATE",
  "EXPIRED_CARD",
  "CARD_DECLINED",
  "CONFIRMATION_REJECTED",
]

export const getRejectReason = (lastName) => (
  rejectReasons.includes(lastName) ? lastName : "PROCESSING_ERROR"
)
