import InviteAccept from '@/components/InviteAccept';

export default function StaffInvite() {
  return <InviteAccept api="/staff" loginPath="/ops/login" heading="Join the exam team" />;
}
