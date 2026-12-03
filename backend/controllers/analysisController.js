const path = require('path');
const Analysis = require('../models/Analysis');
const { generateJson } = require('../services/geminiService');
const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');

const resumeSchema = {
  type: 'object',
  properties: {
    score: { type: 'integer', minimum: 0, maximum: 100 },
    strengths: { type: 'array', items: { type: 'string' } },
    gaps: { type: 'array', items: { type: 'string' } },
    suggestions: { type: 'array', items: { type: 'string' } }
  },
  required: ['score', 'strengths', 'gaps', 'suggestions']
};

const jobMatchSchema = {
  type: 'object',
  properties: {
    score: { type: 'integer', minimum: 0, maximum: 100 },
    summary: { type: 'string' },
    matchedSkills: { type: 'array', items: { type: 'string' } },
    missingSkills: { type: 'array', items: { type: 'string' } },
    suggestions: { type: 'array', items: { type: 'string' } },
    roadmap: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          skill: { type: 'string' },
          estimatedHours: { type: 'integer' },
          steps: { type: 'array', items: { type: 'string' } }
        },
        required: ['skill', 'estimatedHours', 'steps']
      }
    }
  },
  required: ['score', 'summary', 'matchedSkills', 'missingSkills', 'suggestions', 'roadmap']
};

async function extractResumeText(file) {
  const extension = path.extname(file.originalname || '').toLowerCase();
  if (extension === '.pdf') {
    if (file.buffer.subarray(0, 5).toString() !== '%PDF-') {
      const error = new Error('This file does not look like a valid PDF.');
      error.status = 400;
      throw error;
    }
    const parser = new PDFParse({ data: file.buffer });
    try {
      const result = await parser.getText();
      return result.text || '';
    } finally {
      await parser.destroy();
    }
  }

  if (extension === '.docx') {
    if (file.buffer.subarray(0, 2).toString() !== 'PK') {
      const error = new Error('This file does not look like a valid DOCX document.');
      error.status = 400;
      throw error;
    }
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    return result.value || '';
  }

  const error = new Error('Upload a PDF or DOCX resume.');
  error.status = 400;
  throw error;
}

async function createResumeAnalysis(req, res, next, text, fileName = '') {
  try {
    const targetRole = req.body.targetRole || 'the user’s target role';
    if (text.trim().length < 30) {
      return res.status(400).json({ error: 'We could not find enough readable text in this resume. Try another PDF/DOCX or paste the resume text instead.' });
    }

    const result = await generateJson(
      `You are an experienced career coach. Review the resume text for the target role: ${targetRole}. Give fair, specific, constructive feedback based only on the supplied text. Do not invent qualifications. Scores must reflect evidence in the resume.\n\nRESUME:\n${text}`,
      resumeSchema
    );
    const analysis = await Analysis.create({
      user: req.user.id,
      type: 'resume',
      fileName,
      targetRole: req.body.targetRole || '',
      score: result.score,
      strengths: result.strengths,
      gaps: result.gaps,
      suggestions: result.suggestions
    });
    return res.status(201).json({ analysis });
  } catch (error) { return next(error); }
}

exports.analyzeResume = (req, res, next) => createResumeAnalysis(req, res, next, req.body.resumeText || '', req.body.fileName || '');

exports.analyzeUploadedResume = async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a PDF or DOCX resume to upload.' });
  try {
    const text = await extractResumeText(req.file);
    return await createResumeAnalysis(req, res, next, text, req.file.originalname);
  } catch (error) { return next(error); }
};

async function createJobMatch(req, res, next, resumeText, fileName = '') {
  try {
    const { jobDescription = '', targetRole = '' } = req.body;
    if (!jobDescription.trim()) return res.status(400).json({ error: 'A job description is required.' });
    if (resumeText.trim().length < 30) return res.status(400).json({ error: 'Please provide a readable resume with at least 30 characters.' });

    const result = await generateJson(
      `Compare the candidate resume with the job description${targetRole ? ` for ${targetRole}` : ''}. Score the match from 0 to 100 using only evidence in the resume. Distinguish explicit skill matches from missing requirements. Keep advice practical. Create a short learning roadmap only for the most important skill gaps.\n\nRESUME:\n${resumeText}\n\nJOB DESCRIPTION:\n${jobDescription}`,
      jobMatchSchema
    );
    const analysis = await Analysis.create({
      user: req.user.id,
      type: 'job-match',
      fileName,
      targetRole,
      score: result.score,
      strengths: result.matchedSkills,
      gaps: result.missingSkills,
      suggestions: result.suggestions
    });
    return res.status(201).json({
      analysis,
      summary: result.summary,
      matchedSkills: result.matchedSkills,
      missingSkills: result.missingSkills,
      roadmap: result.roadmap
    });
  } catch (error) { return next(error); }
}

exports.matchJob = (req, res, next) => createJobMatch(req, res, next, req.body.resumeText || '', req.body.fileName || '');

exports.matchUploadedResume = async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a PDF or DOCX resume to upload.' });
  try {
    const text = await extractResumeText(req.file);
    return await createJobMatch(req, res, next, text, req.file.originalname);
  } catch (error) { return next(error); }
};
