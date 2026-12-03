const { generateJson, transcribeAudio } = require('../services/geminiService');

exports.chat = async (req, res, next) => {
  try {
    const question = (req.body.message || '').trim();
    if (!question) return res.status(400).json({ error: 'Write a question first.' });
    const result = await generateJson(
      `You are Career Copilot, a practical and supportive career guidance assistant for students and job seekers. Answer the user's career-related question clearly and concisely. Do not claim certainty about facts you do not know.\n\nQuestion: ${question}`,
      { type: 'object', properties: { reply: { type: 'string' } }, required: ['reply'] }
    );
    return res.json({ reply: result.reply });
  } catch (error) { return next(error); }
};

exports.interviewFeedback = async (req, res, next) => {
  try {
    const answer = (req.body.answer || '').trim();
    if (answer.length < 20) return res.status(400).json({ error: 'Write a little more so there is enough to review.' });
    const question = req.body.question || 'Tell me about a project where you had to solve a challenging technical problem.';
    const result = await generateJson(
      `You are an interview coach. Evaluate the candidate's answer to the interview question. Be constructive and specific. Do not infer facts beyond the answer. Score clarity, relevance, concrete actions, and outcome from 0 to 100.\n\nQUESTION:\n${question}\n\nANSWER:\n${answer}`,
      {
        type: 'object',
        properties: {
          feedback: { type: 'string' },
          score: { type: 'integer', minimum: 0, maximum: 100 },
          areasToImprove: { type: 'array', items: { type: 'string' } }
        },
        required: ['feedback', 'score', 'areasToImprove']
      }
    );
    return res.json(result);
  } catch (error) { return next(error); }
};

const interviewQuestionSchema = {
  type: 'object',
  properties: { question: { type: 'string' } },
  required: ['question']
};

exports.startInterview = async (req, res, next) => {
  try {
    const targetRole = (req.body.targetRole || 'software developer').trim();
    const language = req.body.language === 'hi-IN' ? 'Hindi' : 'English';
    const result = await generateJson(
      `You are a professional human-style interviewer conducting a realistic ${targetRole} job interview. Start with a brief natural greeting followed by exactly one clear opening interview question relevant to the role. Do not give the candidate advice yet. Respond in ${language}.`,
      interviewQuestionSchema
    );
    return res.json({ question: result.question });
  } catch (error) { return next(error); }
};

exports.interviewTurn = async (req, res, next) => {
  try {
    const answer = (req.body.answer || '').trim();
    const currentQuestion = (req.body.question || '').trim();
    const targetRole = (req.body.targetRole || 'software developer').trim();
    const language = req.body.language === 'hi-IN' ? 'Hindi' : 'English';
    const history = Array.isArray(req.body.history) ? req.body.history.slice(-5) : [];
    if (!currentQuestion) return res.status(400).json({ error: 'Start an interview before sending an answer.' });
    if (answer.length < 5) return res.status(400).json({ error: 'Give a little more detail before submitting your answer.' });

    const transcript = [
      ...history.map((turn, index) => `Question ${index + 1}: ${String(turn.question || '').slice(0, 1500)}\nCandidate: ${String(turn.answer || '').slice(0, 3000)}`),
      `Question ${history.length + 1}: ${currentQuestion.slice(0, 1500)}\nCandidate: ${answer.slice(0, 3000)}`
    ].join('\n\n');
    const completed = history.length + 1 >= 5;
    const result = await generateJson(
      `You are a professional, warm but realistic interviewer for a ${targetRole} role. Conduct the interview in ${language}. This is a live mock interview. Review the candidate's latest answer, then ${completed ? 'finish the interview with an overall evaluation; do not ask another question' : 'briefly acknowledge the answer and ask exactly one relevant follow-up interview question'} . Base your evaluation only on what the candidate said. Keep the feedback concise, specific, and encouraging. The interview transcript so far is:\n\n${transcript}\n\nFor the final turn, set completed=true, leave nextQuestion empty, and give overall feedback and score. For other turns, set completed=false and provide the nextQuestion.`,
      {
        type: 'object',
        properties: {
          feedback: { type: 'string' },
          score: { type: 'integer', minimum: 0, maximum: 100 },
          nextQuestion: { type: 'string' },
          completed: { type: 'boolean' }
        },
        required: ['feedback', 'score', 'nextQuestion', 'completed']
      }
    );
    return res.json({ ...result, completed });
  } catch (error) { return next(error); }
};


exports.transcribeInterviewAudio = async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'Record an answer before transcribing.' });
  try {
    const language = req.body.language === 'hi-IN' ? 'Hindi' : 'English';
    const transcript = await transcribeAudio(req.file.buffer, req.file.mimetype, language);
    return res.json({ transcript });
  } catch (error) { return next(error); }
};
