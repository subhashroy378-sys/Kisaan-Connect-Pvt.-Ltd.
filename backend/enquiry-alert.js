// Keep customer details in the authenticated dashboard.
export async function enquiryAlert(User, id, env = process.env, send = fetch) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return "Email alerts need Resend setup";
  try {
    const admins = await User.find({admin:true, emailVerified:true})
      .select("email").limit(2).lean();
    if (admins.length !== 1 || !admins[0].email)
      return "Email alerts require one verified admin";
    const result = await send("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": "enquiry-" + id,
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [admins[0].email],
        subject: "New Kisaan Connect enquiry",
        text: "A visitor sent a message. Sign in to Kisaan Connect and open Admin dashboard → Enquiries to read it. Reference " + id,
      }),
    });
    return result.ok ? "Email accepted by Resend" : "Email declined by Resend";
  } catch {
    return "Email alert unconfirmed";
  }
}
