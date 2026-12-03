const Analysis = require('../models/Analysis');
const Roadmap = require('../models/Roadmap');
const User = require('../models/User');
const { generateJson } = require('../services/geminiService');

const roadmapSchema = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    items: {
      type: 'array',
      minItems: 3,
      maxItems: 6,
      items: {
        type: 'object',
        properties: {
          skill: { type: 'string' },
          whyItMatters: { type: 'string' },
          estimatedHours: { type: 'integer', minimum: 1, maximum: 40 },
          steps: { type: 'array', minItems: 2, maxItems: 5, items: { type: 'string' } }
        },
        required: ['skill', 'whyItMatters', 'estimatedHours', 'steps']
      }
    }
  },
  required: ['summary', 'items']
};

exports.getRoadmap = async (req, res, next) => {
  try {
    const [roadmap, latestMatch] = await Promise.all([
      Roadmap.findOne({ user: req.user.id }),
      Analysis.findOne({ user: req.user.id, type: 'job-match' }).sort({ createdAt: -1 }).select('targetRole gaps strengths score createdAt')
    ]);
    return res.json({ roadmap, latestMatch });
  } catch (error) { return next(error); }
};

exports.generateRoadmap = async (req, res, next) => {
  try {
    const [user, latestMatch, existingRoadmap] = await Promise.all([
      User.findById(req.user.id).select('skills targetRole'),
      Analysis.findOne({ user: req.user.id, type: 'job-match' }).sort({ createdAt: -1 }),
      Roadmap.findOne({ user: req.user.id })
    ]);
    const targetRole = (req.body.targetRole || latestMatch?.targetRole || user?.targetRole || 'Frontend Developer').trim();
    const useMatch = Boolean(latestMatch && latestMatch.targetRole?.toLowerCase() === targetRole.toLowerCase());
    const missingSkills = useMatch ? latestMatch.gaps || [] : [];
    const currentSkills = useMatch ? latestMatch.strengths || [] : user?.skills || [];
    const source = useMatch ? 'job-match' : 'role-plan';

    const plan = await generateJson(
      `Create a practical learning roadmap for a student preparing for the role "${targetRole}". Make 3 to 6 skills, ordered by importance. Each skill needs a short reason, a realistic total number of hours, and 2 to 5 concrete steps a beginner can complete. Do not include paid course URLs. ${missingSkills.length ? `Prioritize these skills missing from the user's latest job match: ${missingSkills.join(', ')}.` : 'There is no matching job analysis yet, so create a beginner-friendly role-based plan.'} ${currentSkills.length ? `The user already has evidence of these skills: ${currentSkills.join(', ')}; avoid repeating them as beginner topics unless a higher level is clearly needed.` : ''}`,
      roadmapSchema
    );

    const oldStatuses = new Map((existingRoadmap?.items || []).map(item => [item.skill.toLowerCase(), item.status]));
    const roadmap = await Roadmap.findOneAndUpdate(
      { user: req.user.id },
      {
        user: req.user.id,
        targetRole,
        source,
        sourceAnalysis: useMatch ? latestMatch._id : null,
        summary: plan.summary,
        items: plan.items.map(item => ({ ...item, status: oldStatuses.get(item.skill.toLowerCase()) || 'not-started' }))
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.status(200).json({ roadmap });
  } catch (error) { return next(error); }
};

exports.updateRoadmapItem = async (req, res, next) => {
  try {
    const allowed = ['not-started', 'in-progress', 'completed'];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ error: 'Choose a valid progress status.' });
    const roadmap = await Roadmap.findOne({ user: req.user.id });
    if (!roadmap) return res.status(404).json({ error: 'Create a roadmap before updating progress.' });
    const item = roadmap.items.id(req.params.itemId);
    if (!item) return res.status(404).json({ error: 'Roadmap skill not found.' });
    item.status = req.body.status;
    await roadmap.save();
    return res.json({ roadmap });
  } catch (error) { return next(error); }
};
