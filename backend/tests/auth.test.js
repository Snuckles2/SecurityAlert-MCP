const request = require('supertest');
const express = require('express');
const createApiRouter = require('../routes');
const path = require('path');

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter({
    usersFile: path.join(__dirname, '../data/test-users.json'),
    booksFile: path.join(__dirname, '../data/test-books.json'),
    readJSON: (file) => require('fs').existsSync(file) ? JSON.parse(require('fs').readFileSync(file, 'utf-8')) : [],
    writeJSON: (file, data) => require('fs').writeFileSync(file, JSON.stringify(data, null, 2)),
    authenticateToken: (req, res, next) => next(),
    SECRET_KEY: 'test_secret',
  }));
  return app;
}

const app = createTestApp();

describe('Auth API', () => {
  const testUser = { username: 'testuser', password: 'testpass' };

  it('POST /api/register should fail with missing fields', async () => {
    const res = await request(app).post('/api/register').send({ username: '' });
    expect(res.statusCode).toBe(400);
  });

  it('POST /api/register should succeed with valid data', async () => {
    const res = await request(app).post('/api/register').send(testUser);
    // 201 or 409 if already exists
    expect([201, 409]).toContain(res.statusCode);
  });

  it('POST /api/register should fail if user already exists', async () => {
    await request(app).post('/api/register').send(testUser); // ensure exists
    const res = await request(app).post('/api/register').send(testUser);
    expect(res.statusCode).toBe(409);
  });

  it('POST /api/login should succeed with correct credentials', async () => {
    await request(app).post('/api/register').send(testUser); // ensure exists
    const res = await request(app).post('/api/login').send(testUser);
    expect(res.statusCode).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  it('POST /api/login should fail with wrong password', async () => {
    const res = await request(app).post('/api/login').send({ username: testUser.username, password: 'wrong' });
    expect(res.statusCode).toBe(401);
  });

  it('POST /api/login should fail with missing fields', async () => {
    const res = await request(app).post('/api/login').send({ username: '' });
    expect(res.statusCode).toBe(401);
  });

  it.each(['/api/login', '/api/register'])('%s should limit repeated attempts', async (endpoint) => {
    const limitedApp = createTestApp();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await request(limitedApp).post(endpoint).send({ username: testUser.username, password: 'wrong' });
      expect(res.statusCode).not.toBe(429);
    }

    const res = await request(limitedApp).post(endpoint).send({ username: testUser.username, password: 'wrong' });
    expect(res.statusCode).toBe(429);
  });
});
