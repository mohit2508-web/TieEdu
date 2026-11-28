import { TrackShell } from '@/components/track/TrackShell';
import { Dashboard } from '@/components/track/Dashboard';
import { TodayUploads } from '@/components/track/UploadBoard';

export default function HeadDashboard() {
  return (
    <TrackShell title="Programme dashboard" roles={['head', 'viewer', 'super']}>
      <div className="space-y-5">
        <TodayUploads />
        <Dashboard scopeLabel="All batches" />
      </div>
    </TrackShell>
  );
}
