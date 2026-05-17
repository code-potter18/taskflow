const jwt = require('jsonwebtoken');
const db = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'taskflow-super-secret-key-change-in-prod';

const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db.get('users').find({ id: decoded.id }).value();
    if (!user) return res.status(401).json({ error: 'User not found' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// Check if user is admin of a specific project
const requireProjectAdmin = (req, res, next) => {
  const { projectId } = req.params;
  const membership = db.get('project_members')
    .find({ project_id: projectId, user_id: req.user.id })
    .value();
  if (!membership || membership.role !== 'admin') {
    return res.status(403).json({ error: 'Project admin access required' });
  }
  next();
};

// Check if user is a member of a project (any role)
const requireProjectMember = (req, res, next) => {
  const { projectId } = req.params;
  const membership = db.get('project_members')
    .find({ project_id: projectId, user_id: req.user.id })
    .value();
  if (!membership) {
    return res.status(403).json({ error: 'Project membership required' });
  }
  req.projectRole = membership.role;
  next();
};

const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
};

module.exports = { authenticate, requireProjectAdmin, requireProjectMember, generateToken };