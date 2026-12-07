import TwoFactorLogin from '@/components/TwoFactorLogin';

export default function OpsLogin() {
  return (
    <TwoFactorLogin
      realm={{ api: '/staff', home: '/ops', title: 'TiEEdu Exam Ops', subtitle: 'Ops console for the TiEEdu Exam team', note: 'This console is separate from tieedu.in. Your tieedu.in login does not work here.', other: { href: '/org/login', label: 'From a college or company? Use the organisation sign-in' } }}
    />
  );
}
