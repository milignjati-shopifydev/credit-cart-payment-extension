import { createPaymentSession, getRejectReason } from "~/payments.repository";
import { sessionStorage } from "~/shopify.server";
import PaymentsAppsClient, { PAYMENT } from "~/payments-apps.graphql";
import { json } from "@remix-run/node";
import decryptCreditCardPayload from "~/encryption";

/**
 * Saves and starts a payment session.
 * Returns an empty response and process the payment asyncronously
 */
export const action = async ({ request }) => {
  console.log("🚀 [PAYMENT ROUTE] Received payment session request");
  console.log("📋 [PAYMENT ROUTE] Request details:", {
    method: request.method,
    url: request.url,
    headers: {
      shopifyShopDomain: request.headers.get("shopify-shop-domain"),
      contentType: request.headers.get("content-type"),
      userAgent: request.headers.get("user-agent")
    }
  });

  try {
    const requestBody = await request.json();
    console.log("📦 [PAYMENT ROUTE] Request body received:", requestBody);

    const shopDomain = request.headers.get("shopify-shop-domain");
    console.log("🏪 [PAYMENT ROUTE] Shop domain:", shopDomain);

    const sessionPayload = createParams(requestBody, shopDomain);
    console.log("⚙️ [PAYMENT ROUTE] Session payload created:", sessionPayload);

    const paymentSession = await createPaymentSession(sessionPayload);

    if (!paymentSession) {
      console.error("❌ [PAYMENT ROUTE] Payment session creation failed - returned null/undefined");
      throw new Response("A PaymentSession couldn't be created.", { status: 500 });
    }

    console.log("✅ [PAYMENT ROUTE] Payment session created, starting async processing...");

    // Once the private key is set in encryption.js, this can be used for processing.
    // const creditCard = decryptCard(sessionPayload.paymentMethod.data);

    // Process the payment asyncronously
    setTimeout((async () => { processPayment(paymentSession) }), 0);

    console.log("📤 [PAYMENT ROUTE] Returning 201 response");
    // Return empty response, 201
    return json({}, { status: 201 });
  } catch (error) {
    console.error("💥 [PAYMENT ROUTE] Error processing payment session:", {
      error: error.message,
      stack: error.stack
    });
    throw error;
  }
}

const createParams = ({id, gid, group, amount, currency, test, kind, customer, payment_method, proposed_at, cancel_url, client_details}, shopDomain) => (
  {
    id,
    gid,
    group,
    amount,
    currency,
    test,
    kind,
    customer,
    paymentMethod: payment_method,
    proposedAt: proposed_at,
    cancelUrl: cancel_url,
    shop: shopDomain,
    clientDetails: client_details,
  }
)

const processPayment = async (paymentSession) => {
  console.log("🔄 [PROCESS PAYMENT] Starting payment processing for session:", paymentSession.id);
  
  try {
    const session = (await sessionStorage.findSessionsByShop(paymentSession.shop))[0];
    console.log("🔑 [PROCESS PAYMENT] Found session for shop:", paymentSession.shop);
    
    const client = new PaymentsAppsClient(session.shop, session.accessToken, PAYMENT);

    const { billing_address: billingAddress, shipping_address: shippingAddress } = JSON.parse(paymentSession.customer);
    const firstName = billingAddress.given_name || shippingAddress.given_name;
    const lastName = (billingAddress.family_name || shippingAddress.family_name).toUpperCase();

    console.log("👤 [PROCESS PAYMENT] Customer details:", { firstName, lastName });

    // Last name can be used to simulate a rejection or a 3DS session (optionally frictionless)
    if (firstName === "reject") {
      console.log("❌ [PROCESS PAYMENT] Processing rejection for reason:", lastName);
      await client.rejectSession(paymentSession, { reasonCode: getRejectReason(lastName) });
    } else if (firstName === "pending") {
      console.log("⏳ [PROCESS PAYMENT] Setting payment to pending");
      await client.pendSession(paymentSession);
    } else if (firstName === "3ds") {
      console.log("🔐 [PROCESS PAYMENT] Processing 3DS redirect");
      const redirectUrl = three_d_secure_redirect_url(paymentSession.id, lastName === "FRICTIONLESS");
      await client.redirectSession(paymentSession, redirectUrl);
    } else {
      console.log("✅ [PROCESS PAYMENT] Processing successful payment resolution");
      await client.resolveSession(paymentSession);
    }
    
    console.log("🎉 [PROCESS PAYMENT] Payment processing completed for session:", paymentSession.id);
  } catch (error) {
    console.error("💥 [PROCESS PAYMENT] Error during payment processing:", {
      sessionId: paymentSession.id,
      error: error.message,
      stack: error.stack
    });
    throw error;
  }
}

const three_d_secure_redirect_url = (payment_session_id, is_frictionless) => {
  const url = process.env.SHOPIFY_APP_URL;

  return `${url}/app/three-d-secure/${payment_session_id}${is_frictionless ? "?frictionless=true" : ""}`
}

const decryptCard = ({encrypted_message, ephemeral_public_key, tag}) => {
  return decryptCreditCardPayload({
    encryptedMessage: encrypted_message,
    ephemeralPublicKey: ephemeral_public_key.replace(/\n$/, ""),
    tag
  })
}
