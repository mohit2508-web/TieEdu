import InviteAccept from '@/components/InviteAccept';

export default function OrgInvite() {
  return <InviteAccept api="/org" loginPath="/org/login" heading="Join your organisation" />;
}
