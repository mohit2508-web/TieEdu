import TwoFactorLogin from '@/components/TwoFactorLogin';

export default function OrgLogin() {
  return (
    <TwoFactorLogin
      realm={{ api: '/org', home: '/org', title: 'TiEEdu Exam for organisations', subtitle: 'Workspace for companies, colleges and contest hosts', note: 'Use the work email your organisation was invited with. Two-factor sign-in is required.', alsoNext: '/ops/', other: { href: '/ops/login', label: 'TiEEdu exam team? Use the staff sign-in' } }}
    />
  );
}
