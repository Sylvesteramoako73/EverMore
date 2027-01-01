"use client";

import { useActionState } from "react";
import { savePhoneAction, type PhoneState } from "@/app/actions/phone";
import { Field, SubmitButton } from "@/components/forms";
import { Input } from "@/components/ui/input";

/** The host's own phone number: the one time ask after sign up, and the field in Settings. */
export function PhoneForm({ defaultValue = "", next, submitLabel = "Save number" }: { defaultValue?: string; next?: string; submitLabel?: string }) {
  const [state, action] = useActionState<PhoneState, FormData>(savePhoneAction, undefined);
  return (
    <form action={action} className="space-y-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <Field
        label="Your phone number"
        hint="We use it to help you with your page and your payment. It is never shown on your page."
        errors={state?.error ? [state.error] : undefined}
      >
        <Input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="024 123 4567" defaultValue={defaultValue} required />
      </Field>
      {state?.ok && <p role="status" className="text-sm text-success">Saved.</p>}
      <SubmitButton size="lg" className={next ? "w-full" : undefined} pending="Saving">{submitLabel}</SubmitButton>
    </form>
  );
}
