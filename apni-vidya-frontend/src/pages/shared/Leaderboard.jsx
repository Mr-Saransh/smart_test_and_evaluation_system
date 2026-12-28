import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { GET } from '../../utils/api';
import { AwardIcon, UsersIcon, CheckCircleIcon } from '../../components/common/Icons';
import { LeaderboardView } from '../../components/common/LeaderboardView';

export function Leaderboard() {
  const { institute,user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState('all'); // 'all' for institute-wide
  const [batchLeaderboard, setBatchLeaderboard] = useState([]);
  const [loadingBatchLb, setLoadingBatchLb] = useState(false);


  useEffect(() => {
    if (!institute) return;

    // Load institute leaderboard
    setLoading(true);
    GET(`/leaderboard/${institute.id}`)
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));

    // Load batches for dropdown
    GET(user.role==='teacher'?'/batches/mine':`/batches/all/${institute.id}`)
      .then(res => setBatches(res || []))
      .catch(() => {});
  }, [institute]);

  useEffect(() => {
    if (selectedBatch === 'all') return;
    setLoadingBatchLb(true);
    GET(`/leaderboard/batch/${selectedBatch}`)
      .then(res => setBatchLeaderboard(res || []))
      .catch(() => {})
      .finally(() => setLoadingBatchLb(false));
  }, [selectedBatch]);

  if (!institute) {
    return (
      <div className="empty">
        <h1 className="h1">Institute Required</h1>
        <p className="muted">Please join an institute to view the leaderboard.</p>
      </div>
    );
  }

  if (loading && selectedBatch === 'all') {
    return (
      <div className="g3">
        <div className="skeleton" style={{ height: 100, borderRadius: 12 }} />
        <div className="skeleton" style={{ height: 100, borderRadius: 12 }} />
        <div className="skeleton" style={{ height: 100, borderRadius: 12 }} />
      </div>
    );
  }

  const formatInstituteData = (rawData) => {
    if (!rawData) return [];
    return rawData.map((s, idx) => ({
      ...s,
      rank: rawData.findIndex(row=>row.avg_score===s.avg_score)+1,
      score_display: s.avg_score+'%',
      subtext: s.batch_name
    }));
  };

  const currentInstituteData = formatInstituteData(data?.top_scorers);

  return (
    <div className="animate-fade-in" style={{ padding: 24, maxWidth: 1000, margin: '0 auto' }}>
      <div className="page-header" style={{ marginBottom: 32, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="h1">{selectedBatch === 'all' ? 'Institute Leaderboard' : 'Batch Leaderboard'}</h1>
          <p className="page-subtitle">Average score across published submissions</p>
        </div>
        <div>
          <select
            className="inp"
            style={{ width: 'min(250px,100%)' }}
            value={selectedBatch}
            onChange={e => setSelectedBatch(e.target.value)}
          >
            <option value="all">Institute Overall (All Batches)</option>
            {batches.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
      </div>


      {selectedBatch === 'all' ? (
        <LeaderboardView data={currentInstituteData} loading={loading} />
      ) : (
        <LeaderboardView
          data={(batchLeaderboard?.top_scorers||[]).map(s=>({...s, score_display:s.total_score+"%"}))}
          loading={loadingBatchLb}
        />
      )}
    </div>
  );
}
