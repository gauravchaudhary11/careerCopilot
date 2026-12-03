const User = require('../models/User');
const Analysis = require('../models/Analysis');
const Roadmap = require('../models/Roadmap');

exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    return res.json({ user });
  } catch (error) { return next(error); }
};

exports.updateMe = async (req, res, next) => {
  try {
    const update = {};
    if (typeof req.body.name === 'string') update.name = req.body.name.trim();
    if (typeof req.body.targetRole === 'string') update.targetRole = req.body.targetRole.trim();
    if (Array.isArray(req.body.skills)) update.skills = req.body.skills;
    const user = await User.findByIdAndUpdate(req.user.id, update, { new: true, runValidators: true }).select('-passwordHash');
    return res.json({ user });
  } catch (error) { return next(error); }
};

exports.getDashboard = async (req, res, next) => {
  try {
    const [analyses, analysisCount, roadmap] = await Promise.all([
      Analysis.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(10),
      Analysis.countDocuments({ user: req.user.id }),
      Roadmap.findOne({ user: req.user.id })
    ]);
    const roadmapItems = roadmap?.items || [];
    return res.json({
      profile: { name: req.user.name }, analyses, roadmap,
      stats: {
        analysisCount,
        latestScore: analyses[0]?.score ?? null,
        roadmapCompleted: roadmapItems.filter(item => item.status === 'completed').length,
        roadmapTotal: roadmapItems.length
      }
    });
  } catch (error) { return next(error); }
};
