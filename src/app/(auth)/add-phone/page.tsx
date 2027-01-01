import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PhoneForm } from "@/components/account/phone-form";
import { requireUser } from "@/lib/dal";
import { AuthHeading } from "../auth-heading";

export const metadata: Metadata = { title: "Add your phone number", robots: { index: false } };

export default function AddPhonePage() {
  return (
    <Suspense>
      <AddPhone />
    </Suspense>
  );
}

async function AddPhone() {
  const user = await requireUser();
  if (user.phone) redirect("/dashboard");
  const first = user.name.split(" ")[0] || user.name;
  return (
    <>
      <AuthHeading
        title={`One last thing, ${first}`}
        subtitle="Add the phone number we can reach you on. If anything goes wrong with your page or your payment, we'll call or WhatsApp you."
      />
      <PhoneForm next="/dashboard" submitLabel="Continue" />
    </>
  );
}
