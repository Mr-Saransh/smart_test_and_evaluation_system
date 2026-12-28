const request = require('supertest');
const app = require('../src/server');

describe('Retired routes stay unreachable', () => {
  test.each(['courses','attendance','fees','payments','materials','planner','timetable','live-classes'])('%s has no UI or API handler', async path => {
    await request(app).get('/admin/'+path).expect(404);
    await request(app).get('/api/'+path+'/mine').expect(404);
    await request(app).post('/api/'+path+'/order').expect(404);
  });
  test('old messaging and meeting actions are gone',async()=>{
    for(const name of ['fee','planner']) await request(app).post('/api/notifications/'+name+'-reminders/test').expect(404);
    await request(app).put('/api/batches/test/meet-link').expect(404);
  });
  test('institute subscriptions still require authentication', async()=>{
    await request(app).post('/api/batches/test/subscription/order').expect(401);
  });
});
