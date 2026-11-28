const { Router } = require('express');
const multer = require('multer');
const authRoutes = require('./authRoutes');
const projectRoutes = require('./projectRoutes');
const prisma = require('../models/db');
const config = require('../config');
const { uploadBuffer, isS3Enabled } = require('../services/storageService');

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.get('/', (req, res) => {
  res.json({ message: 'Dev-Yard API', docs: 'TBD' });
});
// router.post('/upload', (req, res) => {
//   console.log(req.body);
//   res.json({ message: JSON.stringify(req.body)});
// });

router.use('/auth', authRoutes);
router.use('/projects', projectRoutes);

// Upload ZIP file directly through backend (port 5001)
router.post('/upload-s3', upload.single('projectFile'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file was uploaded' });
    }

    if (!req.file.originalname.toLowerCase().endsWith('.zip')) {
      return res.status(400).json({ success: false, message: 'Only .zip files are supported' });
    }

    if (!isS3Enabled()) {
      return res.status(500).json({ success: false, message: 'S3 is not configured on backend' });
    }

    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `uploads/${Date.now()}_${safeName}`;
    await uploadBuffer(key, req.file.buffer, req.file.mimetype || 'application/zip');

    const bucket = config.s3.bucket || process.env.S3_BUCKET;
    const region = config.s3.region || process.env.S3_REGION || 'us-east-1';
    const encodedKey = key.split('/').map(encodeURIComponent).join('/');
    const objectUrl = `https://${bucket}.s3.${region}.amazonaws.com/${encodedKey}`;

    return res.json({
      success: true,
      message: 'File uploaded successfully to S3!',
      file: {
        originalName: req.file.originalname,
        key,
        preSignedUrl: objectUrl,
        size: req.file.size,
        uploadedAt: new Date().toISOString()
      }
    });
  } catch (e) {
    console.error('[upload-s3]', e);
    return res.status(500).json({ success: false, message: 'Failed to upload file to S3', detail: e.message });
  }
});

// WARNING: /list exposes entire DB (MVP/debug). Protect with auth in production.
router.get('/list', async (req, res) => {
  try {
    const [users, projects, aiReports, adoptions] = await Promise.all([
      prisma.user.findMany({ select: { id: true, email: true, name: true, createdAt: true } }),
      prisma.project.findMany({
        orderBy: { id: 'desc' },
        select: {
          id: true, title: true, name: true, description: true, originalRepoUrl: true, repoUrl: true,
          botRepoFullName: true, ownerUserId: true, category: true, languages: true, reasonHalted: true,
          documentationUrl: true, demoUrl: true, s3ObjectKey: true, s3ObjectUrl: true, sourceType: true,
          keywords: true, aiSummary: true, aiNextSteps: true, aiHealth: true, aiLastGeneratedAt: true,
          createdAt: true, updatedAt: true
        }
      }),
      prisma.aiReport.findMany({ orderBy: { id: 'desc' } }),
      prisma.adoption.findMany({ orderBy: { id: 'desc' } })
    ]);
    return res.json({ users, projects, aiReports, adoptions });
  } catch (e) {
    console.error('/list error', e);
    return res.status(500).json({ error: 'Failed to list data', detail: e.message });
  }
});

module.exports = router;
