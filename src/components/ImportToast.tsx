import React from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import type { IngestJobStatus } from '../types';

interface ImportToastProps {
  jobs: IngestJobStatus[];
}

export const ImportToast: React.FC<ImportToastProps> = ({ jobs }) => {
  if (jobs.length === 0) return null;

  return (
    <div className="atelier-popover fixed bottom-4 right-4 z-40 w-80 rounded-2xl overflow-hidden">
      <div
        className="px-3.5 py-2.5 text-[11px] font-semibold flex items-center justify-between"
        style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-secondary)' }}
      >
        <span>Import Queue</span>
        <span style={{ color: 'var(--text-muted)' }}>{jobs.length}</span>
      </div>
      <div className="max-h-56 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
        {jobs.map((job) => (
          <div key={job.jobId} className="px-3.5 py-2.5 flex items-start gap-2.5">
            <div className="mt-0.5 shrink-0">
              {job.status === 'done' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              ) : job.status === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-red-500" />
              ) : (
                <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--text-primary)' }} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="text-xs font-medium truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {job.title}
              </div>
              <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                {job.stage}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
