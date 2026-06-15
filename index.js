const express = require('express');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const admin = require('firebase-admin');

// Init Firebase
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(
      JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
    )
  });
}
const db = admin.firestore();

const app = express();

// Stripe webhook — raw body needed for signature verification
app.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'],
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature failed:', err.message);
    return res.status(400).send('Webhook Error');
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const uid = session.metadata?.userId;
    const plan = session.metadata?.plan;
    if (uid && plan) {
      await db.collection('users').doc(uid).update({ plan });
      console.log(`Upgraded user ${uid} to ${plan}`);
    }
  }

  if (event.type === 'customer.subscription.deleted') {
    const sub = event.data.object;
    const uid = sub.metadata?.userId;
    if (uid) {
      await db.collection('users').doc(uid).update({ plan: 'free' });
      console.log(`Downgraded user ${uid} to free`);
    }
  }

  res.json({ received: true });
});

// Health check
app.get('/', (req, res) => res.json({ status: 'BayoFit webhook server running' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
