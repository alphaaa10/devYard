const AWS = require('aws-sdk');

// Configure AWS SDK v2 (required for multer-s3 v2.x)
AWS.config.update({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION || 'us-east-1'
});

const s3 = new AWS.S3();

module.exports = { s3, AWS };