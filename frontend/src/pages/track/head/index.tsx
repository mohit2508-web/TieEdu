import { TrackShell } from '@/components/track/TrackShell';
import { Dashboard } from '@/components/track/Dashboard';

export default function HeadDashboard() {
  return (
    <TrackShell title="Programme dashboard" roles={['head', 'viewer', 'super']}>
      <Dashboard scopeLabel="All batches" />
    </TrackShell>
  );
}
