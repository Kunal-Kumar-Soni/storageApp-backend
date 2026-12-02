import Razorpay from "razorpay";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

export const createSubscriptionUrl = async (planId, userId, totalCount) => {
  const { id } = await razorpay.subscriptions.create({
    plan_id: planId,
    total_count: totalCount,
    notes: { userId },
  });
  return id;
};

export const cancelSubscriptionImmediately = async (subscriptionId) => {
  await razorpay.subscriptions.cancel(subscriptionId, false);
};
