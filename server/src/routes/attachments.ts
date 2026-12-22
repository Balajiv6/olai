import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { DATA_DIR } from '../config';

const router = Router();
export const ATTACHMENTS_DIR = path.join(DATA_DIR, 'attachments');

const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.heic', '.txt',
  '.doc', '.docx', '.xls', '.xlsx',
]);
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const SAFE_NAME = /^[a-f0-9]{32}\.[a-z0-9]{2,5}$/;

/** Folder name for a user (same sanitising rule as the data files). */
export function safeUserDirName(username?: string): string {
  return (username || 'default').replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
}

export function userAttachmentsDir(username?: string): string {
  return path.join(ATTACHMENTS_DIR, safeUserDirName(username));
}

/** Delete every attachment of a user ("delete all data"). */
export function deleteUserAttachments(username?: string): void {
  fs.rmSync(userAttachmentsDir(username), { recursive: true, force: true });
}

function getUsername(req: Request): string | undefined {
  return (req.session as any)?.user?.name;
}

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const dir = userAttachmentsDir(getUsername(req as Request));
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  // Random server-side name: never the client's name, so nothing can be overwritten or guessed.
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomBytes(16).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTENSIONS.has(ext)) cb(null, true);
    else cb(new Error('FILE_TYPE_NOT_ALLOWED'));
  },
});

function resolveOwnFile(req: Request, res: Response): string | null {
  let filename: string;
  try {
    filename = decodeURIComponent(req.params.filename);
  } catch {
    res.status(400).json({ error: 'Invalid filename.' });
    return null;
  }
  if (!SAFE_NAME.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return null;
  }
  return path.join(userAttachmentsDir(getUsername(req)), filename);
}

// Upload attachment for a personal info item
router.post('/:itemId', (req: Request, res: Response, next) => {
  upload.single('file')(req, res, (err: any) => {
    if (err) {
      if (err.message === 'FILE_TYPE_NOT_ALLOWED') {
        res.status(415).json({ error: 'File type not allowed.' });
        return;
      }
      next(err);
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No file uploaded.' });
      return;
    }
    res.json({ success: true, filename: file.filename });
  });
});

// Delete ALL attachments of the current user (used by "delete all my data")
router.delete('/', (req: Request, res: Response) => {
  deleteUserAttachments(getUsername(req));
  res.json({ success: true });
});

// Download attachment (only the owner's files are reachable)
router.get('/:filename', (req: Request, res: Response) => {
  const filePath = resolveOwnFile(req, res);
  if (!filePath) return;
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.download(filePath);
});

// Delete attachment
router.delete('/:filename', (req: Request, res: Response) => {
  const filePath = resolveOwnFile(req, res);
  if (!filePath) return;
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
  res.json({ success: true });
});

export default router;
