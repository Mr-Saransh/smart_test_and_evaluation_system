const { analyseAnswers, progression, topicEvidence, studentAnalytics } = require('../src/services/studentAnalytics');

describe('student report calculations', () => {
  test('Wilson intervals qualify both extremes and avoid overinterpreting small samples', () => {
    expect(topicEvidence(0,0)).toMatchObject({ label: 'insufficient', low: null });
    expect(topicEvidence(3,3).label).toBe('insufficient');
    expect(topicEvidence(4,4)).toMatchObject({ low: 51, high: 100, label: 'strength' });
    expect(topicEvidence(0,4).label).toBe('weakness');
    expect(topicEvidence(7,10).label).toBe('mixed');
  });

  test('all blanks have no accuracy, and are never classed as a weakness', () => {
    const r = analyseAnswers(Array(10).fill({ status: 'blank', topic: 'Algebra' }));
    expect(r).toMatchObject({ accuracy: null, coverage: 0, attempted: 0 });
    expect(r.topics[0]).toMatchObject({ accuracy: null, label: 'insufficient' });
    expect(r.guidance[0]).toMatch(/10 skipped/);
  });

  test('OMR doubles count as attempts, skips only affect coverage, most missed topic comes first', () => {
    const r = analyseAnswers(['correct','invalid','blank','skipped','wrong','incorrect'].map((status,i) =>
      ({ status, topic: i < 2 ? 'Ratio' : 'Roots' })));
    expect(r).toMatchObject({ accuracy: 25, coverage: 66.7, attempted: 4, correct: 1 });
    expect(r.topics.map(t => [t.name, t.accuracy])).toEqual([['Roots',0],['Ratio',50]]);
    expect(r.guidance[0]).toMatch(/invalid OMR/);
    expect(r.guidance[1]).toMatch(/Roots/);
  });

  test('history respects different max marks, negative scores, missing results and the five-test window', () => {
    const test = (score,max_marks=100) => ({ score,max_marks });
    expect(progression(test(10,0),[]).series).toHaveLength(0);
    expect(progression(test('3','4'),[test(1,0)])).toMatchObject({ readiness: null, change: null });
    const r = progression(test('9','10'),[test(70),test(60),test(50),test(-10),test(80)]);
    expect(r.series.map(t => t.score)).toEqual([-10,50,60,70,90]);
    expect(r.readiness).toBe(67.3);
    expect(r.change).toBe(20);
  });

  test('legacy CBT time, missing clocks and OMR never use a made-up duration', async () => {
    const query = async sql => ({rows: sql.includes('WITH latest') ? [{ count:3, lower:1, average:70 }] : []});
    const report = (exam_type, time_taken_min, elapsed_sec) => studentAnalytics({query}, {exam_type},
      { score: 10, max_marks: 20, time_taken_min, elapsed_sec }, [{status:'correct'}, {status:'written'}]);
    expect(await report('online',2,71)).toMatchObject({ speed:35.5, total:1, peersBelow:33.3 });
    expect(await report('online',2)).toMatchObject({ speed:60, approximate:true });
    expect((await report('online',null)).speed).toBeNull();
    expect((await report('omr',2)).speed).toBeNull();
  });
});
