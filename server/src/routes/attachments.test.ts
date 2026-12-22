import request from 'supertest';
import app from '../app';
import fs from 'fs';
import path from 'path';
import { DATA_DIR } from '../config';
import { userAttachmentsDir, ATTACHMENTS_DIR } from './attachments';

const AUTH_FILE = path.join(DATA_DIR, 'auth.json');

function cleanup(): void {
  fs.rmSync(ATTACHMENTS_DIR, { recursive: true, force: true });
  fs.rmSync(AUTH_FILE, { force: true });
  if (fs.existsSync(DATA_DIR)) {
    fs.readdirSync(DATA_DIR).filter((f) => f.startsWith('appdata')).forEach((f) => fs.rmSync(path.join(DATA_DIR, f), { force: true }));
  }
}

async function loginAndGetAgent(userName = 'User') {
  const agent = request.agent(app);
  fs.rmSync(AUTH_FILE, { force: true });
  await agent.post('/api/auth/setup').send({ pin: '1234', userName });
  return agent;
}

const RANDOM_NAME = /^[a-f0-9]{32}\.[a-z0-9]+$/;

describe('Attachments Routes Integration Tests', () => {
  beforeEach(cleanup);
  afterAll(cleanup);

  describe('POST /api/attachments/:itemId', () => {
    it('uploads a file under a random server-side name in the user folder', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent
        .post('/api/attachments/item123')
        .attach('file', Buffer.from('test file content'), 'test_document.pdf');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.filename).toMatch(RANDOM_NAME);
      expect(res.body.filename.endsWith('.pdf')).toBe(true);
      expect(fs.existsSync(path.join(userAttachmentsDir('User'), res.body.filename))).toBe(true);
    });

    it('returns 400 when no file is uploaded', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent.post('/api/attachments/item123');
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/No file uploaded/i);
    });

    it('never overwrites: the same client name gets two different stored names', async () => {
      const agent = await loginAndGetAgent();
      const res1 = await agent.post('/api/attachments/item1').attach('file', Buffer.from('content1'), 'same.pdf');
      const res2 = await agent.post('/api/attachments/item2').attach('file', Buffer.from('content2'), 'same.pdf');
      expect(res1.body.filename).not.toBe(res2.body.filename);
      expect(fs.readdirSync(userAttachmentsDir('User'))).toHaveLength(2);
    });

    it('rejects file types that are not on the allow-list', async () => {
      const agent = await loginAndGetAgent();
      for (const name of ['evil.html', 'run.exe', 'x.svg', 'noext']) {
        const res = await agent.post('/api/attachments/item1').attach('file', Buffer.from('x'), name);
        expect(res.status).toBe(415);
      }
      expect(fs.existsSync(userAttachmentsDir('User'))).toBe(false);
    });

    it('rejects files over the size limit with 413', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent.post('/api/attachments/item1').attach('file', Buffer.alloc(10 * 1024 * 1024 + 10), 'big.pdf');
      expect(res.status).toBe(413);
      expect(res.body.error).toMatch(/too large/i);
    });

    it('requires authentication', async () => {
      const res = await request(app).post('/api/attachments/item1').attach('file', Buffer.from('x'), 'a.pdf');
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/attachments/:filename', () => {
    it('downloads an existing own file', async () => {
      const agent = await loginAndGetAgent();
      const up = await agent.post('/api/attachments/i').attach('file', Buffer.from('Download test content'), 'a.txt');
      const res = await agent.get(`/api/attachments/${up.body.filename}`);
      expect(res.status).toBe(200);
      expect(res.text).toBe('Download test content');
    });

    it('returns 404 for a well-formed name that does not exist', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent.get(`/api/attachments/${'a'.repeat(32)}.pdf`);
      expect(res.status).toBe(404);
      expect(res.body.error).toMatch(/not found/i);
    });

    it('rejects names that are not server-generated (traversal, legacy, special characters)', async () => {
      const agent = await loginAndGetAgent();
      for (const bad of ['%2E%2E%2F%2E%2E%2F%2E%2E%2Fetc%2Fpasswd', 'nonexistent.pdf']) {
        const res = await agent.get(`/api/attachments/${bad}`);
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/Invalid filename/i);
      }
      // Malformed percent-encoding is a generic 400, never a 500
      expect((await agent.get('/api/attachments/%E0%A4%A')).status).toBe(400);
    });

    it("cannot read another user's file", async () => {
      const owner = await loginAndGetAgent('Owner');
      const up = await owner.post('/api/attachments/i').attach('file', Buffer.from('secret'), 'a.txt');
      // A different account (fresh auth file) asks for the same stored name
      const other = await loginAndGetAgent('Intruder');
      const res = await other.get(`/api/attachments/${up.body.filename}`);
      expect(res.status).toBe(404);
    });
  });

  describe('DELETE', () => {
    it('deletes an existing own file', async () => {
      const agent = await loginAndGetAgent();
      const up = await agent.post('/api/attachments/i').attach('file', Buffer.from('x'), 'a.txt');
      const filePath = path.join(userAttachmentsDir('User'), up.body.filename);
      const res = await agent.delete(`/api/attachments/${up.body.filename}`);
      expect(res.status).toBe(200);
      expect(fs.existsSync(filePath)).toBe(false);
    });

    it('returns success even if the file does not exist', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent.delete(`/api/attachments/${'b'.repeat(32)}.pdf`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('rejects invalid filenames', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent.delete('/api/attachments/bad*file?.txt');
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Invalid filename/i);
    });

    it("cannot delete another user's file", async () => {
      const owner = await loginAndGetAgent('Owner');
      const up = await owner.post('/api/attachments/i').attach('file', Buffer.from('keep'), 'a.txt');
      const ownerFile = path.join(userAttachmentsDir('Owner'), up.body.filename);
      const other = await loginAndGetAgent('Intruder');
      await other.delete(`/api/attachments/${up.body.filename}`);
      expect(fs.existsSync(ownerFile)).toBe(true);
    });

    it('DELETE /api/attachments removes all of the current user files', async () => {
      const agent = await loginAndGetAgent();
      await agent.post('/api/attachments/i').attach('file', Buffer.from('x'), 'a.txt');
      expect((await agent.delete('/api/attachments')).status).toBe(200);
      expect(fs.existsSync(userAttachmentsDir('User'))).toBe(false);
    });

    it('DELETE /api/data erases the data file and the attachments', async () => {
      const agent = await loginAndGetAgent();
      await agent.post('/api/attachments/i').attach('file', Buffer.from('x'), 'a.txt');
      const res = await agent.delete('/api/data').send({ pin: '1234' });
      expect(res.status).toBe(200);
      expect(fs.existsSync(userAttachmentsDir('User'))).toBe(false);
    });
  });
});
