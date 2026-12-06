"use client";

import { useActionState } from "react";
import { createCampaign, joinCampaign, type FormState } from "./actions";

export function CreateCampaignForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createCampaign, {});
  return (
    <form action={action} className="card space-y-3">
      <h2 className="text-2xl font-bold">Start a campaign (you are the GM)</h2>
      <input className="input" name="name" placeholder="Campaign name" required maxLength={100} />
      <textarea className="input" name="description" placeholder="Short description (optional)" rows={2} />
      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      <button className="btn" disabled={pending}>Create campaign</button>
    </form>
  );
}

export function JoinCampaignForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(joinCampaign, {});
  return (
    <form action={action} className="card space-y-3">
      <h2 className="text-2xl font-bold">Join a friend&apos;s campaign</h2>
      <input className="input font-mono" name="code" placeholder="Invite code from your GM" required />
      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      <button className="btn" disabled={pending}>Join</button>
    </form>
  );
}
